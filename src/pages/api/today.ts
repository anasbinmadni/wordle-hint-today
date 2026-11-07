import type { APIRoute } from "astro";
import { buildClues, displayDate, getToday } from "../../lib/daily";

export const prerender = false;

/**
 * Spoiler-safe delivery for the clue ladder. The homepage and clue page
 * ship clues 1-2 in HTML; everything later is fetched from here only
 * after the reader taps "Reveal clue".
 *
 * ?clues=1 returns the ladder WITHOUT the answer (used by
 * /today-wordle-clue, where the answer is never rendered at all).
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
    const clues = cluesOnly ? allClues.filter((c) => c.kind !== "answer") : allClues;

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

    if (!cluesOnly) body.answer = daily.analysis.word;

    return new Response(JSON.stringify(body), {
        headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=120",
        },
    });
};
