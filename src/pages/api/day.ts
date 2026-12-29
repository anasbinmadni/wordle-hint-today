import type { APIRoute } from "astro";
import { getDaily, isRealApiDate, ladderPayload, liveWindow } from "../../lib/daily";

export const prerender = false;

/**
 * Same ladder payload as /api/today, for a specific date
 * (?date=YYYY-MM-DD, optional ?n=K for one step, exactly as /api/today;
 * with no ?n the full payload is served for backward compatibility).
 * Used by dated archive pages so their content also stays out of the
 * initial HTML. Dates later than the newest live date (UTC+14) are refused.
 */
export const GET: APIRoute = async ({ url }) => {
    const date = url.searchParams.get("date") ?? "";
    const w = liveWindow();

    if (!isRealApiDate(date) || date < "2021-06-19" || date > w.maxDate) {
        return new Response(JSON.stringify({ error: "Invalid or future date." }), {
            status: 400,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
    }

    const daily = await getDaily(date);
    if (!daily) {
        return new Response(JSON.stringify({ error: "Puzzle not available." }), {
            status: 404,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
    }

    const { status, body } = await ladderPayload(daily, url.searchParams.get("n"), { withAnswer: true });

    return new Response(JSON.stringify(body), {
        status,
        headers: {
            "Content-Type": "application/json",
            // A date that is still someone's today carries a live answer:
            // keep it out of shared caches. Finished puzzles cache publicly.
            "Cache-Control": date >= w.minDate ? "private, max-age=120" : "public, max-age=3600",
        },
    });
};
