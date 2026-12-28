import { defineMiddleware } from "astro:middleware";

// Security headers on every SSR/API response (static assets get theirs from
// Cloudflare/_headers). CSP is scoped to what the site actually uses:
// self + Google Fonts + inline JSON-LD/interaction scripts.
export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  const h = response.headers;
  // JSON endpoints are for the page scripts, not for search results. The same
  // header is also set at the Cloudflare edge; this keeps it if that rule goes.
  // (Deliberately no robots.txt Disallow: it would hide this header from Google.)
  if (context.url.pathname.startsWith("/api/")) h.set("X-Robots-Tag", "noindex");
  if (!h.has("Strict-Transport-Security"))
    h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("X-Frame-Options", "SAMEORIGIN");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  h.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ")
  );
  return response;
});
