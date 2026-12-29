/**
 * Ladder step 1: a dictionary meaning for the answer, fetched server-side
 * only when a reader asks for that step through the API. Never rendered
 * into HTML.
 *
 * Source: dictionaryapi.dev (free, no key). The answer word and its obvious
 * inflections are removed from the definition text; a definition that would
 * still contain the answer (anywhere, any case) is skipped. If no clean
 * definition is found, or the lookup fails or times out, the step falls
 * back to a plain note pointing at step 2 (the word's shape). Nothing is
 * invented, and the word is never logged.
 */

const VOWELS = new Set(["a", "e", "i", "o", "u"]);
const TIMEOUT_MS = 3000;
const CACHE_VERSION = "v1";

// Per-isolate memo, keyed by date. Only real definitions are kept, so a
// failed lookup is retried on the next request.
const memo = new Map<string, string>();

/** C/V shape, e.g. "C V C C V". Y counts as a consonant. */
export function shapePattern(word: string): string {
    return word
        .toLowerCase()
        .split("")
        .map((l) => (VOWELS.has(l) ? "V" : "C"))
        .join(" ");
}

// The word's shape now lives in step 2 (letter pattern), so the fallback
// says plainly that no meaning is available instead of repeating it.
export function shapeFallback(_word: string): string {
    return "No dictionary meaning is available for this puzzle right now. Step 2, the letter pattern, gives the word's shape, repeats and rare letters instead.";
}

/** The answer itself plus common inflections, as whole-word patterns. */
function variants(word: string): string[] {
    const w = word.toLowerCase();
    const out = new Set<string>([w]);
    for (const suf of ["s", "es", "ed", "d", "ing", "er", "ers", "est", "ly", "y", "ies", "ied"]) out.add(w + suf);
    if (w.endsWith("e")) {
        const stem = w.slice(0, -1);
        for (const suf of ["ing", "ed", "er", "ers", "est"]) out.add(stem + suf);
    }
    if (w.endsWith("y")) {
        const stem = w.slice(0, -1);
        for (const suf of ["ies", "ied", "ier", "iest", "ily"]) out.add(stem + suf);
    }
    // Doubled final consonant: "plan" -> "planned", "planning".
    const last = w.charAt(w.length - 1);
    if (last && !VOWELS.has(last)) for (const suf of ["ed", "ing", "er"]) out.add(w + last + suf);
    return [...out].sort((a, b) => b.length - a.length);
}

function scrub(text: string, word: string): string {
    let out = text;
    for (const v of variants(word)) {
        out = out.replace(new RegExp(`\\b${v}\\b`, "gi"), "this word");
    }
    return out;
}

/** Definitions that only point back at another form say nothing useful. */
const UNHELPFUL = /^(plural|alternative|alternate|obsolete|archaic|misspelling|abbreviation|initialism|acronym|simple past|past tense|past participle|present participle|third-person|comparative|superlative)\b/i;

interface DictDefinition { definition?: string }
interface DictMeaning { partOfSpeech?: string; definitions?: DictDefinition[] }
interface DictEntry { meanings?: DictMeaning[] }

function article(pos: string): string {
    return /^[aeiou]/i.test(pos) ? "an" : "a";
}

function tidy(text: string): string {
    let t = text.replace(/\s+/g, " ").trim();
    if (!/[.!?]$/.test(t)) t += ".";
    return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Pick the first clear definition that can be shown without the answer. */
export function pickDefinition(entries: unknown, word: string): string | null {
    if (!Array.isArray(entries)) return null;
    const lower = word.toLowerCase();
    const candidates: { pos: string; def: string; scrubbed: boolean; short: boolean }[] = [];
    // Entries stay in the dictionary's own order. Within an entry, read the
    // part of speech with the most senses first: "dirty" is mainly an
    // adjective, though its verb sense is listed first.
    const bySenses = (ms: DictMeaning[]) =>
        ms.map((m, i) => ({ m, i }))
            .sort((x, y) => (y.m?.definitions?.length ?? 0) - (x.m?.definitions?.length ?? 0) || x.i - y.i)
            .map((x) => x.m);
    for (const entry of entries as DictEntry[]) {
        for (const m of bySenses(entry?.meanings ?? [])) {
            const pos = (m?.partOfSpeech || "").trim().toLowerCase();
            for (const d of m?.definitions ?? []) {
                const raw = (d?.definition || "").trim();
                if (raw.length < 12 || raw.length > 220 || UNHELPFUL.test(raw)) continue;
                const cleaned = scrub(raw, word);
                // The hard rule: never return text that contains the answer.
                if (cleaned.toLowerCase().includes(lower)) continue;
                candidates.push({ pos, def: cleaned, scrubbed: cleaned !== raw, short: raw.length < 24 });
            }
        }
    }
    // Prefer a full definition that never mentioned the word at all, then
    // any full one, then whatever is left.
    const best =
        candidates.find((c) => !c.scrubbed && !c.short) ??
        candidates.find((c) => !c.short) ??
        candidates[0];
    if (!best) return null;
    const body = tidy(best.def);
    const text = best.pos ? `As ${article(best.pos)} ${best.pos}: ${body}` : body;
    return text.toLowerCase().includes(lower) ? null : text;
}

async function kvBinding(): Promise<any> {
    try {
        const { env } = await import("cloudflare:workers");
        return (env as { WORDLE_CACHE?: any }).WORDLE_CACHE ?? null;
    } catch {
        return null;
    }
}

/**
 * The meaning-clue text for a puzzle. Always resolves to a string that
 * does not contain the answer.
 */
export async function meaningClue(word: string, apiDate: string): Promise<string> {
    const key = `meaning-${CACHE_VERSION}-${apiDate}`;
    const lower = word.toLowerCase();
    const safe = (t: string | null | undefined) => (t && !t.toLowerCase().includes(lower) ? t : null);

    const hit = safe(memo.get(key));
    if (hit) return hit;

    const kv = await kvBinding();
    if (kv) {
        try {
            const cached = safe(await kv.get(key));
            if (cached) {
                memo.set(key, cached);
                return cached;
            }
        } catch {
            /* fall through to a live lookup */
        }
    }

    let text: string | null = null;
    try {
        const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(lower)}`, {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (res.ok) text = safe(pickDefinition(await res.json(), word));
    } catch {
        text = null;
    }

    if (!text) return shapeFallback(word);

    memo.set(key, text);
    if (kv) {
        try {
            await kv.put(key, text, { expirationTtl: 60 * 60 * 24 * 45 });
        } catch {
            /* caching is best-effort */
        }
    }
    return text;
}
