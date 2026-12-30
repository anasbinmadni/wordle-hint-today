import { getCachedWordle } from "./cache";
import { meaningClue } from "./meaning";
import type { WordleData } from "./nyt";

/**
 * Shared daily-puzzle helpers. All facts are derived from the NYT Wordle
 * data layer (lib/cache.ts -> lib/nyt.ts). Nothing here invents data:
 * if the API gives no answer, callers get null and must render a fallback.
 */

export const SITE = "https://wordlehinttoday.online";

/** Calendar date (YYYY-MM-DD) at a fixed UTC offset, in hours. */
export function dateAtOffset(now: Date, offsetHours: number): string {
    return new Date(now.getTime() + offsetHours * 3600000).toISOString().slice(0, 10);
}

/**
 * The site's default puzzle date: the UTC calendar date. Wordle rolls over
 * at each player's own local midnight, so no single zone is "right"; UTC
 * flips early (ahead of the Americas) and every other live date is one tap
 * away in the date switcher.
 */
export function todayApiDate(now: Date = new Date()): string {
    return dateAtOffset(now, 0);
}

export interface LiveWindow {
    /** Calendar date at UTC-12: the oldest date that is still "today" somewhere. */
    minDate: string;
    /** Calendar date at UTC+14: the newest date that is already "today" somewhere. */
    maxDate: string;
    utcDate: string;
}

/**
 * Every date that is "today" somewhere on Earth right now (UTC-12 .. UTC+14).
 * Answers for these dates are spoilers for someone and must never be printed
 * outside the answer step and the answer page.
 */
export function liveWindow(now: Date = new Date()): LiveWindow {
    return { minDate: dateAtOffset(now, -12), maxDate: dateAtOffset(now, 14), utcDate: dateAtOffset(now, 0) };
}

/** The 2 or 3 dates of the live window, oldest first. */
export function windowDates(w: LiveWindow = liveWindow()): string[] {
    const out: string[] = [];
    for (let d = w.minDate; d <= w.maxDate; d = shiftApiDate(d, 1)) out.push(d);
    return out;
}

/** True for a real calendar date written YYYY-MM-DD (rejects 2026-02-30). */
export function isRealApiDate(s: string | null | undefined): s is string {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(`${s}T12:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** A ?date= value if it is a real date inside the live window, else null. */
export function resolvePuzzleDate(param: string | null | undefined, now: Date = new Date()): string | null {
    if (!isRealApiDate(param)) return null;
    const w = liveWindow(now);
    return param >= w.minDate && param <= w.maxDate ? param : null;
}

/** True while a date is someone's today (or later): its answer is a spoiler. */
export function isLiveOrFuture(apiDate: string, now: Date = new Date()): boolean {
    return apiDate >= liveWindow(now).minDate;
}

/** The newest date whose answer may be printed (the day before minDate). */
export function latestFinishedDate(now: Date = new Date()): string {
    return shiftApiDate(liveWindow(now).minDate, -1);
}

/**
 * The `count` puzzle dates immediately before an anchor date, newest first
 * (anchor-1, anchor-2, ...). This is the "latest N" rollover window for
 * recent-puzzle lists: it always includes yesterday's puzzle relative to
 * the anchor, even while that puzzle is still "today" somewhere
 * (UTC-12) and its answer may not be printed yet. Callers must mask /
 * hints-link any row that isLiveOrFuture() and only print answers for
 * finished rows. Dates are pure calendar arithmetic, so the window is
 * always exactly `count` long even if a data lookup fails.
 */
export function previousPuzzleDates(anchorDate: string, count: number): string[] {
    return Array.from({ length: count }, (_, i) => shiftApiDate(anchorDate, -(i + 1)));
}

/*
 * Indexation window: the single source of truth for which archive pages are
 * indexable and listed in the sitemap (used by sitemap.xml.ts,
 * wordle-hint-[slug].astro and archive/[year]/[month].astro; never copy these
 * numbers elsewhere).
 *
 * Why (GSC, 2026-12-30): 5 pages indexed vs ~2,100 "not indexed". The sitemap
 * listed every dated puzzle page since 2021-06-19 (~2,000 thin, near-duplicate
 * pages) plus all 67 month archives, so crawl budget and the site's quality
 * signal went to old archive pages instead of the daily money pages. Old pages
 * stay live and crawlable ("noindex, follow", self-canonical, NOT blocked in
 * robots.txt, so Google can see the noindex and still follow their links);
 * only the recent window is indexable and in the sitemap.
 */

/** Dated puzzle pages: the most recent N finished puzzles are indexable. */
export const INDEXABLE_DATED_DAYS = 30;
/** Month archives: the current month (UTC) plus the previous N-1 are indexable. */
export const INDEXABLE_ARCHIVE_MONTHS = 3;

/**
 * The indexable dated-page range: [from, toExclusive). toExclusive is the
 * live window's minDate (dates still "today" somewhere 302 to the homepage
 * and are never listed), so the range is exactly the newest
 * INDEXABLE_DATED_DAYS finished puzzles.
 */
export function indexableDatedRange(now: Date = new Date()): { from: string; toExclusive: string } {
    const toExclusive = liveWindow(now).minDate;
    return { from: shiftApiDate(toExclusive, -INDEXABLE_DATED_DAYS), toExclusive };
}

/** True if a finished dated puzzle page should be indexable. */
export function isIndexableDatedPage(apiDate: string, now: Date = new Date()): boolean {
    const r = indexableDatedRange(now);
    return apiDate >= r.from && apiDate < r.toExclusive;
}

/** The indexable month archives, newest first: the current UTC month and the previous ones. */
export function indexableArchiveMonths(now: Date = new Date()): { year: number; month: number }[] {
    const [y, m] = todayApiDate(now).split("-").map(Number);
    return Array.from({ length: INDEXABLE_ARCHIVE_MONTHS }, (_, i) => {
        const idx = y * 12 + (m - 1) - i;
        return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
    }).filter((x) => x.year > 2021 || (x.year === 2021 && x.month >= 6));
}

/** True if /archive/{year}/{month} should be indexable. */
export function isIndexableArchiveMonth(year: number, month: number, now: Date = new Date()): boolean {
    return indexableArchiveMonths(now).some((x) => x.year === year && x.month === month);
}

/** "Dec 29" */
export function tinyDate(apiDate: string): string {
    return new Date(`${apiDate}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function shiftApiDate(apiDate: string, days: number): string {
    const d = new Date(`${apiDate}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

/** "Saturday, November 7, 2026" */
export function displayDate(apiDate: string, withYear = true): string {
    return new Date(`${apiDate}T12:00:00Z`).toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        ...(withYear ? { year: "numeric" as const } : {}),
        timeZone: "UTC",
    });
}

/** "November 7, 2026" */
export function shortDate(apiDate: string): string {
    return new Date(`${apiDate}T12:00:00Z`).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
    });
}

/** Puzzle number for a date: days since launch (2021-06-19 = #0). */
export function puzzleNumberForDate(apiDate: string): number {
    const launch = Date.UTC(2021, 5, 19);
    const [y, m, d] = apiDate.split("-").map(Number);
    return Math.round((Date.UTC(y, m - 1, d) - launch) / 86400000);
}

export function datedSlug(number: number, apiDate: string): string {
    return `/wordle-hint-${number}-${apiDate}`;
}

export interface WordAnalysis {
    word: string;
    letters: string[];
    vowels: number;
    vowelList: string[];
    consonants: number;
    firstLetter: string;
    lastLetter: string;
    hasRepeating: boolean;
    repeatedLetters: string[];
    rareLetters: string[];
    difficultyScore: number;
    difficultyLabel: "Easy" | "Moderate" | "Hard";
}

const VOWELS = ["a", "e", "i", "o", "u"];
const RARE = ["q", "z", "j", "x", "v", "k", "w"];

/**
 * The site's difficulty model (unchanged from the original site so archive
 * ratings stay consistent): base 4, +2 for repeated letters, +1 per rare
 * letter, +1 for one-or-fewer vowels, -1 for three or more vowels.
 */
export function analyzeWord(solution: string): WordAnalysis {
    const word = solution.toUpperCase();
    const letters = word.toLowerCase().split("");
    const vowelList = letters.filter((l) => VOWELS.includes(l));
    const vowels = vowelList.length;
    const counts = new Map<string, number>();
    for (const l of letters) counts.set(l, (counts.get(l) ?? 0) + 1);
    const repeatedLetters = [...counts.entries()].filter(([, n]) => n > 1).map(([l]) => l.toUpperCase());
    const hasRepeating = repeatedLetters.length > 0;
    const rareLetters = letters.filter((l) => RARE.includes(l)).map((l) => l.toUpperCase());

    let score = 4;
    if (hasRepeating) score += 2;
    score += rareLetters.length;
    if (vowels <= 1) score += 1;
    if (vowels >= 3) score -= 1;
    score = Math.min(10, Math.max(1, score));

    return {
        word,
        letters: word.split(""),
        vowels,
        vowelList: [...new Set(vowelList)].map((l) => l.toUpperCase()),
        consonants: 5 - vowels,
        firstLetter: word.charAt(0),
        lastLetter: word.charAt(4),
        hasRepeating,
        repeatedLetters,
        rareLetters: [...new Set(rareLetters)],
        difficultyScore: score,
        difficultyLabel: score >= 7 ? "Hard" : score <= 4 ? "Easy" : "Moderate",
    };
}

export interface Clue {
    n: number;
    label: string;
    hint: string;
    text: string;
    /** "meaning" is filled in server-side by resolveClues(); the rest are static. */
    key: "meaning" | "pattern" | "first" | "last" | "tiles" | "answer";
    /** Every step is delivered by the API on request; none ships in HTML. */
    delivery: "api";
    kind: "text" | "tiles" | "answer";
    tiles?: { letter: string; state: "green" | "gold" | "gray" | "blank" }[];
}

/** Vowel clarifier shown once per page wherever the count appears. */
export const VOWEL_NOTE = "A E I O U; Y not counted";

export function vowelPhrase(n: number): string {
    return `${n} vowel${n === 1 ? "" : "s"}`;
}

/** C/V shape, e.g. "C V C C V". Y counts as a consonant. */
function shapeOf(a: WordAnalysis): string {
    return a.letters.map((l) => (["A", "E", "I", "O", "U"].includes(l) ? "V" : "C")).join(" ");
}

/**
 * The six-step clue ladder, gentlest first:
 *   1 meaning, 2 letter pattern, 3 first letter, 4 last letter,
 *   5 tile reveal (first, center and last letters in place), 6 answer.
 * Difficulty and vowel count are static, spoiler-safe facts shown in the
 * page header, not a step. No step's content is ever in initial HTML:
 * pages render only n/label/hint/kind, and the API returns one step per
 * request. Steps 1-5 can be opened in any order; only the answer asks for
 * a second, confirming tap.
 */
export function buildClues(a: WordAnalysis, puzzleNumber?: number): Clue[] {
    const blank = { letter: "", state: "blank" as const };
    const green = (letter: string) => ({ letter, state: "green" as const });
    const center = a.letters[2];
    return [
        {
            n: 1,
            key: "meaning",
            label: "Meaning",
            hint: "What the word means, with the word taken out.",
            text: "", // filled by resolveClues() only when this step is requested
            delivery: "api",
            kind: "text",
        },
        {
            n: 2,
            key: "pattern",
            label: "Letter pattern",
            hint: "Repeats, rare letters and the word's shape.",
            text: (a.hasRepeating
                ? `Watch out: the answer repeats the letter${a.repeatedLetters.length === 1 ? "" : "s"} ${a.repeatedLetters.join(", ")}. It has ${a.consonants} consonant slot${a.consonants === 1 ? "" : "s"}, and ${a.rareLetters.length ? `it uses the uncommon letter${a.rareLetters.length === 1 ? "" : "s"} ${a.rareLetters.join(", ")}.` : "it uses common consonants only."}`
                : `All five letters are different, so there are no repeats to trip you up. The word has ${a.consonants} consonant${a.consonants === 1 ? "" : "s"}, and ${a.rareLetters.length ? `${a.rareLetters.length === 1 ? "one of them is" : "some of them are"} the uncommon ${a.rareLetters.join(", ")}.` : "all of them are common letters."}`) +
                ` Its shape is ${shapeOf(a)} (C is a consonant, V a vowel; Y counts as a consonant).`,
            delivery: "api",
            kind: "text",
        },
        {
            n: 3,
            key: "first",
            label: "First letter",
            hint: "How the word starts.",
            text: `The answer starts with the letter ${a.firstLetter}.`,
            delivery: "api",
            kind: "tiles",
            tiles: [green(a.firstLetter), blank, blank, blank, blank],
        },
        {
            n: 4,
            key: "last",
            label: "Last letter",
            hint: "How the word ends.",
            text: `The answer ends with the letter ${a.lastLetter}.`,
            delivery: "api",
            kind: "tiles",
            tiles: [blank, blank, blank, blank, green(a.lastLetter)],
        },
        {
            n: 5,
            key: "tiles",
            label: "Tile reveal",
            hint: "First, center and last letters in place.",
            text: `Three of five letters are now in place: ${a.firstLetter} in square 1, ${center} in the center (square 3) and ${a.lastLetter} in square 5. Squares 2 and 4 are still yours to find.`,
            delivery: "api",
            kind: "tiles",
            tiles: [green(a.firstLetter), blank, green(center), blank, green(a.lastLetter)],
        },
        {
            n: 6,
            key: "answer",
            label: "The answer",
            hint: "Two taps, for when you are out of guesses.",
            text: puzzleNumber !== undefined ? `The answer to Wordle #${puzzleNumber} is ${a.word}.` : `The answer is ${a.word}.`,
            delivery: "api",
            kind: "answer",
            tiles: a.letters.map(green),
        },
    ];
}

/** Ladder metadata safe for HTML: number, label, hint, kind. No content. */
export function ladderMeta(a: WordAnalysis, opts: { withAnswer: boolean }) {
    return buildClues(a)
        .filter((c) => opts.withAnswer || c.kind !== "answer")
        .map(({ n, label, hint, kind }) => ({ n, label, hint, kind }));
}

/**
 * Fill in server-side content (the meaning clue) for the clues about to be
 * sent. Only called from the API, only for the clues in the response.
 */
export async function resolveClues(clues: Clue[], daily: { apiDate: string; analysis: WordAnalysis }): Promise<Clue[]> {
    return Promise.all(
        clues.map(async (c) => {
            if (c.key !== "meaning") return c;
            return { ...c, text: await meaningClue(daily.analysis.word, daily.apiDate) };
        })
    );
}

/**
 * The API response body for a ladder request. ?n=K returns only step K;
 * withAnswer=false drops the answer step (and 404s a request for it).
 * The answer string is attached only when the answer step itself is sent.
 */
export async function ladderPayload(
    daily: DailyPuzzle,
    nParam: string | null,
    opts: { withAnswer: boolean }
): Promise<{ status: number; body: Record<string, unknown> }> {
    const ladder = buildClues(daily.analysis, daily.data.days_since_launch).filter((c) => (opts.withAnswer && nParam !== null) || c.kind !== "answer");
    const single = nParam !== null ? ladder.find((c) => String(c.n) === nParam) : undefined;
    if (nParam !== null && !single) return { status: 404, body: { error: "No such clue." } };
    const clues = await resolveClues(single ? [single] : ladder, daily);
    const body: Record<string, unknown> = {
        puzzleNumber: daily.data.days_since_launch,
        date: displayDate(daily.apiDate),
        apiDate: daily.apiDate,
        difficulty: { score: daily.analysis.difficultyScore, label: daily.analysis.difficultyLabel },
        vowels: daily.analysis.vowels,
        clues: clues.map(({ n, label, kind, text, tiles }) => ({ n, label, kind, text, ...(tiles ? { tiles } : {}) })),
    };
    if (clues.some((c) => c.kind === "answer")) body.answer = daily.analysis.word;
    return { status: 200, body };
}

export interface DailyPuzzle {
    apiDate: string;
    data: WordleData;
    analysis: WordAnalysis;
}

export async function getDaily(apiDate: string): Promise<DailyPuzzle | null> {
    try {
        const data = await getCachedWordle(apiDate);
        if (!data || !data.solution) return null;
        return { apiDate, data, analysis: analyzeWord(data.solution) };
    } catch {
        return null;
    }
}

/** The puzzle for the default (UTC) date. */
export async function getToday(): Promise<DailyPuzzle | null> {
    return getDaily(todayApiDate());
}
