import type { APIRoute } from "astro";
import { getDaily, ladderPayload, resolvePuzzleDate, todayApiDate } from "../../lib/daily";

export const prerender = false;

/**
 * Spoiler-safe delivery for the clue ladder. No step's content is in any
 * page's HTML; the ladder fetches one step per tap from here.
 *
 *   ?date=D    a date inside the live window (a date that is "today"
 *              somewhere, UTC-12 .. UTC+14). Default: the UTC date.
 *              A date outside the window is a 400.
 *   ?n=K       only step K (1 meaning, 2 letter pattern, 3 first letter,
 *              4 last letter, 5 tile reveal, 6 answer). The answer string
 *              is in the response only when step 6 itself is asked for.
 *   ?clues=1   the ladder WITHOUT the answer (used by /today-wordle-clue,
 *              where the answer is never available); with ?n=6 it is 404.
 *
 * With no ?n the full payload is still served, so pages cached before the
 * per-step ladder shipped keep working.
 */
const json = (status: number, body: unknown, cache = "private, max-age=120") =>
    new Response(JSON.stringify(body), {
        status,
        // Always someone's today, so it may carry a live answer: never stored by shared caches.
        headers: { "Content-Type": "application/json", "Cache-Control": cache },
    });

export const GET: APIRoute = async ({ url }) => {
    const dateParam = url.searchParams.get("date");
    let date = todayApiDate();
    if (dateParam !== null) {
        const resolved = resolvePuzzleDate(dateParam);
        if (!resolved) return json(400, { error: "That date is not live anywhere right now. Use /api/day for past puzzles." }, "no-store");
        date = resolved;
    }

    const daily = await getDaily(date);
    if (!daily) return json(503, { error: "This puzzle is not available yet." }, "no-store");

    const withAnswer = url.searchParams.get("clues") !== "1";
    const { status, body } = await ladderPayload(daily, url.searchParams.get("n"), { withAnswer });
    return json(status, body);
};
