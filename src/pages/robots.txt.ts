import type { APIRoute } from "astro";

// Everything is crawlable. Deliberately no Disallow for /api/ (it carries an
// X-Robots-Tag: noindex header, which a Disallow would hide from Google) or
// for old archive pages (they are "noindex, follow"; Google must crawl them
// to see that).
const robots = `User-agent: *
Allow: /

Sitemap: https://wordlehinttoday.online/sitemap.xml`;

export const GET: APIRoute = () =>
    new Response(robots, {
        headers: { "Content-Type": "text/plain" },
    });
