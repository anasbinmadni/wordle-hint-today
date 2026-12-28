import type { APIRoute } from "astro";
import { getConnections } from "../../lib/connections";
import { displayDate, todayApiDate } from "../../lib/daily";

export const prerender = false;

/**
 * Connections groups for /connections-hint. Category titles and words
 * are the spoilers, so none of them are in that page's HTML — they are
 * fetched from here, one tap at a time.
 */
export const GET: APIRoute = async () => {
    const apiDate = todayApiDate();
    const data = await getConnections(apiDate);

    if (!data) {
        return new Response(JSON.stringify({ error: "Today's Connections puzzle is not available yet." }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
        });
    }

    return new Response(
        JSON.stringify({
            puzzleId: data.id,
            date: displayDate(apiDate),
            apiDate,
            editor: data.editor,
            // Normalised for the page: groups in difficulty order
            // (yellow, green, blue, purple), category title + plain word list.
            groups: data.categories.map((c) => ({
                category: c.title,
                cards: c.cards.map((card) => card.content),
            })),
        }),
        {
            headers: {
                "Content-Type": "application/json",
                // Carries today's groups: never stored by shared caches.
                "Cache-Control": "private, max-age=120",
            },
        }
    );
};
