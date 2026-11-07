import type { APIRoute } from "astro";
import { puzzleNumberForDate, todayApiDate } from "../lib/daily";

// Daily pages genuinely change every day: lastmod = today (ET).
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

const staticPages: { path: string; lastmod?: string; priority: string }[] = [
    { path: "/wordle-solver", priority: "0.9" },
    { path: "/wordle-stats", priority: "0.8" },
    { path: "/past-answers", priority: "0.8" },
    { path: "/wordle-archive", priority: "0.7" },
    { path: "/blog", priority: "0.7" },
    { path: "/blog/wordle-strategy-guide", lastmod: REBUILD_DATE, priority: "0.7" },
    { path: "/blog/how-to-play-wordle", priority: "0.6" },
    { path: "/blog/best-wordle-starting-words", priority: "0.6" },
    { path: "/blog/wordle-tips-and-tricks", priority: "0.6" },
    { path: "/blog/wordle-vs-connections", priority: "0.6" },
    { path: "/about", priority: "0.4" },
    { path: "/contact", priority: "0.3" },
    { path: "/privacy-policy", priority: "0.2" },
    { path: "/terms-of-service", priority: "0.2" },
];

export const GET: APIRoute = async () => {
    const baseUrl = "https://wordlehinttoday.online";
    const today = todayApiDate();
    const [ty, tm] = today.split("-").map(Number);

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

    for (const path of dailyPages) {
        const priority = path === "/" ? "1.0" : "0.9";
        xml += `  <url>\n    <loc>${baseUrl}${path}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>${priority}</priority>\n  </url>\n`;
    }

    for (const page of staticPages) {
        xml += `  <url>\n    <loc>${baseUrl}${page.path}</loc>\n`;
        if (page.lastmod) xml += `    <lastmod>${page.lastmod}</lastmod>\n`;
        xml += `    <changefreq>weekly</changefreq>\n    <priority>${page.priority}</priority>\n  </url>\n`;
    }

    // Month archives, June 2021 -> current month
    for (let y = 2021; y <= ty; y++) {
        const startM = y === 2021 ? 6 : 1;
        const endM = y === ty ? tm : 12;
        for (let m = startM; m <= endM; m++) {
            const isCurrent = y === ty && m === tm;
            const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
            const lastmod = isCurrent ? today : `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
            xml += `  <url>\n    <loc>${baseUrl}/archive/${y}/${String(m).padStart(2, "0")}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>\n`;
        }
    }

    // Dated puzzle pages, 2021-06-19 -> today (ET)
    const start = new Date("2021-06-19T12:00:00Z");
    const end = new Date(`${today}T12:00:00Z`);
    for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
        const apiDate = d.toISOString().slice(0, 10);
        const id = puzzleNumberForDate(apiDate);
        xml += `  <url>\n    <loc>${baseUrl}/wordle-hint-${id}-${apiDate}</loc>\n    <lastmod>${apiDate}</lastmod>\n    <changefreq>yearly</changefreq>\n    <priority>0.5</priority>\n  </url>\n`;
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
