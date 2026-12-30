import type { APIRoute } from "astro";
import { isRealApiDate, liveWindow, puzzleNumberForDate } from "../../lib/daily";

export const prerender = false;

/**
 * Community poll counts for the daily puzzle, stored in the existing
 * WORDLE_CACHE KV namespace under `poll:<date>`.
 *
 * Honesty rules: counts are only ever votes actually recorded through
 * this endpoint on this site — never seeded, estimated or borrowed from
 * NYT. A hashed-IP marker (`poll-vote:<date>:<sha256>`, 60-day TTL)
 * keeps one counted vote per connection per puzzle; changing or clearing
 * a pick moves/removes that vote. The raw IP is never stored. If KV is
 * unavailable (local dev without bindings) the endpoint says so with
 * 503 and the client falls back to its clearly labelled local record.
 *
 *   GET  /api/poll?date=YYYY-MM-DD        -> { date, puzzleNumber, total, counts, average }
 *   POST /api/poll { date, vote }         -> same shape after recording,
 *        plus { recorded: true, yourVote } confirming the write landed
 *        vote is "1".."6", "x" (didn't get it), or null (clear my vote)
 *
 * Cache discipline: every response is no-store (browser + CDN), the
 * client fetches with cache:"no-store", and KV reads use the shortest
 * cacheTtl KV allows (30s), so a recorded vote is reflected on the next
 * read instead of a stale edge copy. KV itself is eventually consistent
 * across locations; the POST response carries the counts as written, so
 * the voter's own screen is never downgraded by a lagging replica.
 */

const VOTES = ["1", "2", "3", "4", "5", "6", "x"] as const;
type Vote = (typeof VOTES)[number];
type Counts = Record<Vote, number>;

const emptyCounts = (): Counts => ({ "1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "6": 0, x: 0 });

const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
        status,
        headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
            "CDN-Cache-Control": "no-store",
        },
    });

async function getKv(): Promise<any | null> {
    try {
        const { env } = await import("cloudflare:workers");
        return (env as { WORDLE_CACHE?: any }).WORDLE_CACHE ?? null;
    } catch {
        return null;
    }
}

/** Only dates that are "today" somewhere (plus the day just finished, for late voters) may be polled. */
function pollableDate(date: string | null | undefined): date is string {
    if (!isRealApiDate(date)) return false;
    const w = liveWindow();
    const dayBeforeMin = new Date(`${w.minDate}T12:00:00Z`);
    dayBeforeMin.setUTCDate(dayBeforeMin.getUTCDate() - 1);
    return date >= dayBeforeMin.toISOString().slice(0, 10) && date <= w.maxDate;
}

async function readCounts(kv: any, date: string): Promise<Counts> {
    const raw = await kv.get(`poll:${date}`, { type: "json", cacheTtl: 30 }).catch(() => null);
    const counts = emptyCounts();
    if (raw && typeof raw === "object") {
        for (const v of VOTES) {
            const n = Number((raw as Record<string, unknown>)[v]);
            if (Number.isFinite(n) && n > 0) counts[v] = Math.floor(n);
        }
    }
    return counts;
}

function payload(date: string, counts: Counts) {
    const total = VOTES.reduce((sum, v) => sum + counts[v], 0);
    const solved = ["1", "2", "3", "4", "5", "6"].reduce((sum, v) => sum + counts[v as Vote], 0);
    const guessSum = ["1", "2", "3", "4", "5", "6"].reduce(
        (sum, v) => sum + counts[v as Vote] * Number(v),
        0
    );
    return {
        date,
        puzzleNumber: puzzleNumberForDate(date),
        total,
        counts,
        solved,
        average: solved ? Math.round((guessSum / solved) * 10) / 10 : null,
        source: "Votes recorded on WordleHintToday.online for this puzzle. Not NYT figures.",
    };
}

async function voterMarker(request: Request, date: string): Promise<string | null> {
    const ip =
        request.headers.get("cf-connecting-ip") ||
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        "";
    if (!ip) return null;
    const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`wht-poll:${date}:${ip}`)
    );
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    return `poll-vote:${date}:${hex}`;
}

export const GET: APIRoute = async ({ url }) => {
    const date = url.searchParams.get("date");
    if (!pollableDate(date)) return json(400, { error: "That date is not open for voting." });
    const kv = await getKv();
    if (!kv) return json(503, { error: "Community counts are unavailable right now.", available: false });
    return json(200, payload(date, await readCounts(kv, date)));
};

export const POST: APIRoute = async ({ request }) => {
    // Same-origin only: a cross-site form/fetch must not move counts.
    const origin = request.headers.get("origin");
    if (origin) {
        try {
            if (new URL(origin).host !== new URL(request.url).host) {
                return json(403, { error: "Cross-origin votes are not accepted." });
            }
        } catch {
            return json(403, { error: "Cross-origin votes are not accepted." });
        }
    }
    let body: { date?: unknown; vote?: unknown };
    try {
        body = await request.json();
    } catch {
        return json(400, { error: "Expected a JSON body." });
    }
    const date = typeof body.date === "string" ? body.date : null;
    const vote = body.vote === null ? null : typeof body.vote === "string" ? body.vote : undefined;
    if (!pollableDate(date)) return json(400, { error: "That date is not open for voting." });
    if (vote !== null && !(VOTES as readonly string[]).includes(vote ?? "")) {
        return json(400, { error: "Vote must be 1-6, x, or null to clear." });
    }
    const kv = await getKv();
    if (!kv) return json(503, { error: "Community counts are unavailable right now.", available: false });

    const marker = await voterMarker(request, date);
    const previous: string | null = marker ? await kv.get(marker, { cacheTtl: 30 }).catch(() => null) : null;
    const counts = await readCounts(kv, date);

    if (previous !== vote) {
        if (previous && (VOTES as readonly string[]).includes(previous)) {
            counts[previous as Vote] = Math.max(0, counts[previous as Vote] - 1);
        }
        if (vote) counts[vote as Vote] += 1;
        await kv.put(`poll:${date}`, JSON.stringify(counts));
        if (marker) {
            if (vote) await kv.put(marker, vote, { expirationTtl: 60 * 60 * 24 * 60 });
            else await kv.delete(marker);
        }
        // Write verification: read the counts back at the shortest KV
        // cacheTtl. The response still carries the counts as written
        // (a lagging replica must not un-record this vote on screen);
        // writeVerified simply reports whether the read-back already
        // matches, which the local gate asserts end-to-end.
        const readBack = await readCounts(kv, date);
        const writeVerified = VOTES.every((v) => readBack[v] === counts[v]);
        return json(200, { ...payload(date, counts), recorded: true, yourVote: vote, writeVerified });
    }
    // Same vote again from this connection: already counted once.
    return json(200, { ...payload(date, counts), recorded: true, yourVote: vote, writeVerified: true });
};
