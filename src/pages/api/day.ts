import type { APIRoute } from "astro";
import { buildClues, displayDate, getDaily, todayApiDate } from "../../lib/daily";

export const prerender = false;

/**
 * Same ladder payload as /api/today, for a specific past date
 * (?date=YYYY-MM-DD). Used by dated archive pages so their answer also
 * stays out of the initial HTML. Future dates are refused.
 */
export const GET: APIRoute = async ({ url }) => {
    const date = url.searchParams.get("date") ?? "";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "2021-06-19" || date > todayApiDate()) {
        return new Response(JSON.stringify({ error: "Invalid or future date." }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
        });
    }

    const daily = await getDaily(date);
    if (!daily) {
        return new Response(JSON.stringify({ error: "Puzzle not available." }), {
            status: 404,
            headers: { "Content-Type": "application/json" },
        });
    }

    return new Response(
        JSON.stringify({
            puzzleNumber: daily.data.days_since_launch,
            date: displayDate(daily.apiDate),
            apiDate: daily.apiDate,
            difficulty: {
                score: daily.analysis.difficultyScore,
                label: daily.analysis.difficultyLabel,
            },
            clues: buildClues(daily.analysis),
            answer: daily.analysis.word,
        }),
        {
            headers: {
                "Content-Type": "application/json",
                // Today's date carries today's answer: keep it out of shared caches.
                "Cache-Control": date === todayApiDate() ? "private, max-age=120" : "public, max-age=3600",
            },
        }
    );
};
