import type { APIRoute } from "astro";
import { liveWindow, puzzleNumberForDate, todayApiDate } from "../lib/daily";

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
];

// Single sitemap for the site (the @astrojs/sitemap integration is gone).
// No <changefreq>/<priority>: Google ignores both; lastmod is what counts.
const staticPages: { path: string; lastmod?: string }[] = [
    { path: "/wordle-solver" },
    { path: "/wordle-stats" },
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

    // Month archives, June 2021 -> current month
    for (let y = 2021; y <= ty; y++) {
        const startM = y === 2021 ? 6 : 1;
        const endM = y === ty ? tm : 12;
        for (let m = startM; m <= endM; m++) {
            const isCurrent = y === ty && m === tm;
            const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
            const lastmod = isCurrent ? today : `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
            xml += `  <url>\n    <loc>${baseUrl}/archive/${y}/${String(m).padStart(2, "0")}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>\n`;
        }
    }

    // Dated puzzle pages, 2021-06-19 -> the newest finished puzzle. A date
    // that is still "today" anywhere (>= UTC-12 date) redirects to
    // /?date=..., so it is not listed.
    const start = new Date("2021-06-19T12:00:00Z");
    const end = new Date(`${liveWindow().minDate}T12:00:00Z`);
    for (let d = new Date(start); d < end; d.setUTCDate(d.getUTCDate() + 1)) {
        const apiDate = d.toISOString().slice(0, 10);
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
