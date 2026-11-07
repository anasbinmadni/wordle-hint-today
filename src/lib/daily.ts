import { getCachedWordle } from "./cache";
import type { WordleData } from "./nyt";

/**
 * Shared daily-puzzle helpers. All facts are derived from the NYT Wordle
 * data layer (lib/cache.ts -> lib/nyt.ts). Nothing here invents data:
 * if the API gives no answer, callers get null and must render a fallback.
 */

export const SITE = "https://wordlehinttoday.online";

/** Today in America/New_York (Wordle's home timezone), as YYYY-MM-DD. */
export function todayApiDate(now: Date = new Date()): string {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}`;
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
    /** "ssr" clues are spoiler-safe and may render server-side; "api" clues load on user action. */
    delivery: "ssr" | "api";
    kind: "text" | "tiles" | "answer";
    tiles?: { letter: string; state: "green" | "gold" | "grey" | "blank" }[];
}

/**
 * The six-step progressive clue ladder. Clues 1-2 are the spoiler-safe
 * facts the plan allows in initial HTML (vowel count, first letter,
 * difficulty). Clues 3-6 and the answer are delivered by /api/today only
 * after a reader asks for them.
 */
export function buildClues(a: WordAnalysis): Clue[] {
    const patternTiles = a.letters.map((letter, i) => {
        if (i === 0) return { letter, state: "green" as const };
        if (i === 4) return { letter, state: "green" as const };
        return { letter: "", state: "blank" as const };
    });

    return [
        {
            n: 1,
            label: "How hard is it?",
            hint: "Difficulty and vowel count — no letters yet.",
            text: `Today's puzzle is rated ${a.difficultyLabel} (${a.difficultyScore}/10) and the answer contains ${a.vowels} vowel${a.vowels === 1 ? "" : "s"}${a.vowelList.length ? ` (${a.vowelList.join(", ")})` : ""}.`,
            delivery: "ssr",
            kind: "text",
        },
        {
            n: 2,
            label: "First letter",
            hint: "The letter the answer starts with.",
            text: `The answer starts with the letter ${a.firstLetter}.`,
            delivery: "ssr",
            kind: "tiles",
            tiles: [
                { letter: a.firstLetter, state: "green" },
                { letter: "", state: "blank" },
                { letter: "", state: "blank" },
                { letter: "", state: "blank" },
                { letter: "", state: "blank" },
            ],
        },
        {
            n: 3,
            label: "Last letter",
            hint: "The letter the answer ends with.",
            text: `The answer ends with the letter ${a.lastLetter}.`,
            delivery: "api",
            kind: "tiles",
            tiles: [
                { letter: "", state: "blank" },
                { letter: "", state: "blank" },
                { letter: "", state: "blank" },
                { letter: "", state: "blank" },
                { letter: a.lastLetter, state: "green" },
            ],
        },
        {
            n: 4,
            label: "Letter pattern",
            hint: "Repeats, rare letters and the shape of the word.",
            text: a.hasRepeating
                ? `Watch out: the answer repeats the letter ${a.repeatedLetters.join(", ")}. It has ${a.consonants} consonant slots, and ${a.rareLetters.length ? `it uses the uncommon letter ${a.rareLetters.join(", ")}.` : "it uses common consonants only."}`
                : `All five letters are different — no repeats to trip you up. The word has ${a.consonants} consonants, and ${a.rareLetters.length ? `one of them is the uncommon ${a.rareLetters.join(", ")}.` : "all of them are common letters."}`,
            delivery: "api",
            kind: "text",
        },
        {
            n: 5,
            label: "Both ends, filled in",
            hint: "First and last letters in place — the middle is yours.",
            text: `With both ends in place, three letters remain. Say the shape out loud: ${a.firstLetter} – – – ${a.lastLetter}.`,
            delivery: "api",
            kind: "tiles",
            tiles: patternTiles,
        },
        {
            n: 6,
            label: "The answer",
            hint: "Only reveal this if you are out of guesses.",
            text: `The answer to today's Wordle is ${a.word}.`,
            delivery: "api",
            kind: "answer",
            tiles: a.letters.map((letter) => ({ letter, state: "green" as const })),
        },
    ];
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

export async function getToday(): Promise<DailyPuzzle | null> {
    return getDaily(todayApiDate());
}
