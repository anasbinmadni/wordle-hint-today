import type { APIRoute } from "astro";
import { buildClues, displayDate, getToday } from "../../lib/daily";

export const prerender = false;

/**
 * Spoiler-safe delivery for the clue ladder. The homepage and clue page
 * ship only clue 1 (difficulty and vowel count, no letters) in HTML;
 * clue 2 (first letter) and everything later is fetched from here only
 * after the reader taps "Reveal clue".
 *
 * ?n=K returns only clue K (the ladder fetches one clue per tap), so the
 * answer is in the response only when clue 6 itself is asked for.
 *
 * ?clues=1 returns the ladder WITHOUT the answer (used by
 * /today-wordle-clue, where the answer is never rendered at all); combined
 * with ?n=6 it returns 404.
 *
 * With neither parameter the full payload is still served, so pages cached
 * before the per-clue ladder shipped keep working.
 */
export const GET: APIRoute = async ({ url }) => {
    const daily = await getToday();

    if (!daily) {
        return new Response(JSON.stringify({ error: "Today's puzzle is not available yet." }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
        });
    }

    const cluesOnly = url.searchParams.get("clues") === "1";
    const allClues = buildClues(daily.analysis);
    const ladder = cluesOnly ? allClues.filter((c) => c.kind !== "answer") : allClues;

    const nParam = url.searchParams.get("n");
    const single = nParam !== null ? ladder.find((c) => String(c.n) === nParam) : undefined;
    if (nParam !== null && !single) {
        return new Response(JSON.stringify({ error: "No such clue." }), {
            status: 404,
            headers: { "Content-Type": "application/json", "Cache-Control": "private, max-age=120" },
        });
    }
    const clues = single ? [single] : ladder;
    const includesAnswer = clues.some((c) => c.kind === "answer");

    const body: Record<string, unknown> = {
        puzzleNumber: daily.data.days_since_launch,
        date: displayDate(daily.apiDate),
        apiDate: daily.apiDate,
        difficulty: {
            score: daily.analysis.difficultyScore,
            label: daily.analysis.difficultyLabel,
        },
        clues,
    };

    if (includesAnswer) body.answer = daily.analysis.word;

    return new Response(JSON.stringify(body), {
        headers: {
            "Content-Type": "application/json",
            // Carries today's answer: never stored by shared caches.
            "Cache-Control": "private, max-age=120",
        },
    });
};
