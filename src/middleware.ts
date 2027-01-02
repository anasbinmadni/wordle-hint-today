import { defineMiddleware } from "astro:middleware";

// Security headers on every SSR/API response. Static assets and prerendered
// pages never reach this code: they get the SAME headers from
// public/_headers — change both together. CSP is scoped to what the site
// actually uses: self (fonts are self-hosted) + small inline scripts (ladder, solver,
// countdown). 'unsafe-inline' stays for those scripts: no user input is ever
// rendered unescaped and the only third-party script is the Google tag
// (GA4: googletagmanager.com loads it, google-analytics.com receives hits),
// so the residual risk is low; nonces/hashes are a follow-up (handover).
export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  const h = response.headers;
  // JSON endpoints are for the page scripts, not for search results. The same
  // header is also set at the Cloudflare edge; this keeps it if that rule goes.
  // (Deliberately no robots.txt Disallow: it would hide this header from Google.)
  if (context.url.pathname.startsWith("/api/")) h.set("X-Robots-Tag", "noindex");
  // SSR HTML: never cached for more than 60 s, so no browser or edge copy
  // outlives a daily rollover (UTC default date, live window UTC-12..UTC+14)
  // by more than a minute. The answer page carries a live answer (any
  // ?date= too): private (no shared cache). Responses that already
  // chose a policy (API routes, sitemap) keep theirs.
  const type = h.get("Content-Type") ?? "";
  if (!h.has("Cache-Control") && (type.includes("text/html") || (response.status >= 300 && response.status < 400))) {
    const isAnswer = context.url.pathname.replace(/\/+$/, "") === "/today-wordle-answer";
    h.set("Cache-Control", isAnswer ? "private, max-age=60" : "public, max-age=60");
  }
  if (!h.has("Strict-Transport-Security"))
    h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("X-Frame-Options", "SAMEORIGIN");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "img-src 'self' data: https://www.google-analytics.com https://www.googletagmanager.com",
      "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com",
      "manifest-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "upgrade-insecure-requests",
    ].join("; ")
  );
  return response;
});
