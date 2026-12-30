import type { APIRoute } from "astro";
import { indexableArchiveMonths, indexableDatedRange, puzzleNumberForDate, shiftApiDate, todayApiDate } from "../lib/daily";
import { ANSWERS_SNAPSHOT_THROUGH } from "../lib/answers-meta";

// Daily pages genuinely change every day: lastmod = the UTC date (the
// date they render by default).
// Static content pages change rarely: lastmod = the rebuild date.
// Archive pages gain a row/link context over time; month pages lastmod = month end or today.

const REBUILD_DATE = "2026-11-07";

const dailyPages = [
    "/",
    "/today-wordle-answer",
    "/today-wordle-clue",
    "/today-wordle-difficulty",
    "/connections-hint",
    // Solver pool tops up with each finished puzzle, so it changes daily.
    "/wordle-solver",
];

// Single sitemap for the site (the @astrojs/sitemap integration is gone).
// No <changefreq>/<priority>: Google ignores both; lastmod is what counts.
const staticPages: { path: string; lastmod?: string }[] = [
    { path: "/wordle-word-checker", lastmod: "2026-12-30" },
    { path: "/wordle-stats", lastmod: ANSWERS_SNAPSHOT_THROUGH },
    { path: "/past-answers" },
    { path: "/wordle-archive" },
    { path: "/blog" },
    // Same value as each guide's Article dateModified (last real content edit).
    { path: "/blog/wordle-strategy-guide", lastmod: REBUILD_DATE },
    { path: "/blog/how-to-play-wordle", lastmod: REBUILD_DATE },
    { path: "/blog/best-wordle-starting-words", lastmod: REBUILD_DATE },
    { path: "/blog/wordle-tips-and-tricks", lastmod: REBUILD_DATE },
    { path: "/blog/wordle-vs-connections", lastmod: REBUILD_DATE },
    { path: "/about" },
    { path: "/contact" },
    { path: "/privacy-policy" },
    { path: "/terms-of-service" },
];

export const GET: APIRoute = async () => {
    const baseUrl = "https://wordlehinttoday.online";
    const today = todayApiDate();
    const [ty, tm] = today.split("-").map(Number);

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

    for (const path of dailyPages) {
        xml += `  <url>\n    <loc>${baseUrl}${path}</loc>\n    <lastmod>${today}</lastmod>\n  </url>\n`;
    }

    for (const page of staticPages) {
        xml += `  <url>\n    <loc>${baseUrl}${page.path}</loc>\n`;
        if (page.lastmod) xml += `    <lastmod>${page.lastmod}</lastmod>\n`;
        xml += `  </url>\n`;
    }

    // Month archives: only the indexable window (current UTC month + previous
    // ones, see INDEXABLE_ARCHIVE_MONTHS). Older months are "noindex, follow"
    // and stay out of the sitemap. Oldest first.
    for (const { year: y, month: m } of [...indexableArchiveMonths()].reverse()) {
        const isCurrent = y === ty && m === tm;
        const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
        const lastmod = isCurrent ? today : `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
        xml += `  <url>\n    <loc>${baseUrl}/archive/${y}/${String(m).padStart(2, "0")}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>\n`;
    }

    // Dated puzzle pages: only the newest INDEXABLE_DATED_DAYS finished
    // puzzles. The window ends at the live window's minDate (exclusive): a
    // date still "today" anywhere redirects to /?date=..., so it is not
    // listed. Older dated pages are "noindex, follow" and not listed.
    const { from, toExclusive } = indexableDatedRange();
    for (let apiDate = from; apiDate < toExclusive; apiDate = shiftApiDate(apiDate, 1)) {
        if (apiDate < "2021-06-19") continue;
        const id = puzzleNumberForDate(apiDate);
        xml += `  <url>\n    <loc>${baseUrl}/wordle-hint-${id}-${apiDate}</loc>\n    <lastmod>${apiDate}</lastmod>\n  </url>\n`;
    }

    xml += `</urlset>`;

    return new Response(xml, {
        headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=3600",
        },
    });
};

// Disable prerendering to ensure it's always fresh
export const prerender = false;
