#!/usr/bin/env node
/**
 * Spoiler gate. Usage: node scripts/spoiler-check.mjs http://localhost:8787
 *
 * For every date that is "today" somewhere on Earth (UTC-12 .. UTC+14), its
 * answer (obtained ONLY from /api/today?date=D&n=6) must not appear in any
 * spoiler-safe page: raw HTML, tag-stripped text, or runs of tile letters.
 * Also checks the meaning clue and the tile reveal are answer-free, that the
 * clue-only API refuses the answer step, and that dated pages for live dates
 * 302 to /?date=D. Round-16 additions: live surfaces (home, clue, difficulty)
 * must not leak a live answer's first/last letter via "starts/ends with the
 * letter X" phrasing, homepage HTML must contain no "vowel" word at all, and
 * legacy alias URLs must 301 to their canonicals. (The difficulty page's
 * vowel COUNT is an intentional spoiler-safe fact and stays allowed; only
 * letter leaks are checked there.) Prints PASS/FAIL per check and never
 * prints an answer.
 * No dependencies; Node 18+.
 */

const base = (process.argv[2] || "").replace(/\/+$/, "");
if (!/^https?:\/\//.test(base)) {
    console.error("Usage: node scripts/spoiler-check.mjs <base-url>");
    process.exit(2);
}

let failures = 0;
let passes = 0;
const report = (ok, name, detail = "") => {
    if (ok) passes++;
    else failures++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

// Same rule as src/lib/daily.ts liveWindow().
const dateAt = (now, h) => new Date(now.getTime() + h * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => {
    const x = new Date(`${d}T12:00:00Z`);
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
};
const now = new Date();
const minDate = dateAt(now, -12);
const maxDate = dateAt(now, 14);
const live = [];
for (let d = minDate; d <= maxDate; d = shift(d, 1)) live.push(d);
const puzzleNumber = (d) => {
    const [y, m, day] = d.split("-").map(Number);
    return Math.round((Date.UTC(y, m - 1, day) - Date.UTC(2021, 5, 19)) / 86400000);
};

async function get(path, opts = {}) {
    const res = await fetch(base + path, { redirect: "manual", headers: { Accept: opts.json ? "application/json" : "text/html" } });
    const text = await res.text();
    return { status: res.status, location: res.headers.get("location"), cache: res.headers.get("cache-control"), text };
}

const stripTags = (html) =>
    html
        .replace(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi, " $1 ") // keep JSON-LD text
        .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
        .replace(/<[^>]+>/g, "")
        .replace(/&[a-z#0-9]+;/gi, " ");

/** Letters of consecutive tiles inside each .tiles group, e.g. ["ABCDE", "F"]. */
function tileRuns(html) {
    const groups = html.split(/class="tiles[\s"]/).slice(1);
    return groups.map((g) => {
        const end = g.search(/<\/span>\s*<\/span>/);
        const chunk = end >= 0 ? g.slice(0, end + 7) : g;
        return [...chunk.matchAll(/<span\b[^>]*class="tile\b[^"]*"[^>]*>\s*([A-Za-z])\s*<\/span>/g)].map((m) => m[1]).join("");
    });
}

const wholeWord = (word) => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`, "i");

// 1) Answers for live dates, from the answer step only. Kept in memory, never printed.
const answers = new Map();
for (const d of live) {
    const r = await get(`/api/today?date=${d}&n=6`, { json: true });
    let word = null;
    try {
        word = JSON.parse(r.text).answer || null;
    } catch {}
    const ok = r.status === 200 && typeof word === "string" && /^[a-z]{5}$/i.test(word);
    report(ok, `answer step available for live date ${d} (#${puzzleNumber(d)})`, ok ? "" : `status ${r.status}`);
    if (ok) answers.set(d, word.toLowerCase());
}
if (!answers.size) {
    console.log("No live answers could be loaded; nothing to check against.");
    process.exit(1);
}

function assertClean(label, html) {
    const text = stripTags(html);
    const runs = tileRuns(html).map((r) => r.toLowerCase());
    for (const [d, word] of answers) {
        const re = wholeWord(word);
        report(!re.test(html), `${label}: raw HTML free of ${d} answer`);
        report(!re.test(text), `${label}: page text free of ${d} answer`);
        report(!runs.some((r) => r.includes(word)), `${label}: tile runs free of ${d} answer`);
    }
}

// 1b) Positive control: the detector must find each answer on the answer
// page (the one place it belongs), or a clean result below means nothing.
for (const [d, word] of answers) {
    const r = await get(`/today-wordle-answer?date=${d}`);
    const runs = tileRuns(r.text).map((x) => x.toLowerCase());
    const found = wholeWord(word).test(stripTags(r.text)) && runs.some((x) => x.includes(word));
    report(r.status === 200 && found, `control: detector finds the ${d} answer on /today-wordle-answer?date=${d}`);
    report((r.cache || "").includes("private"), `/today-wordle-answer?date=${d}: Cache-Control private`, r.cache || "none");
}

// 2) Spoiler-safe pages.
const pages = [
    "/",
    ...live.map((d) => `/?date=${d}`),
    "/?date=1999-01-01",
    "/today-wordle-clue",
    ...live.map((d) => `/today-wordle-clue?date=${d}`),
    "/today-wordle-difficulty",
    ...live.map((d) => `/today-wordle-difficulty?date=${d}`),
    "/wordle-archive",
    "/past-answers",
    "/wordle-word-checker",
    ...[...new Set(live.map((d) => d.slice(0, 7)))].map((ym) => `/archive/${ym.replace("-", "/")}`),
];
for (const path of pages) {
    const r = await get(path);
    if (r.status !== 200) {
        report(false, `${path}: status 200`, `got ${r.status}`);
        continue;
    }
    assertClean(path, r.text);
}

// 2b) Homepage and clue page render the requested date and keep the canonical query-free.
for (const [path, canon] of [["/", "https://wordlehinttoday.online/"], ["/today-wordle-clue", "https://wordlehinttoday.online/today-wordle-clue"]]) {
    for (const d of live) {
        const r = await get(`${path}?date=${d}`);
        const canonical = (r.text.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
        report(canonical === canon, `${path}?date=${d}: canonical is query-free`);
        report(r.text.includes(`datetime="${d}"`) && r.text.includes(`#${puzzleNumber(d)}`), `${path}?date=${d}: renders that date and puzzle number`);
        report(new RegExp(`aria-current="page"[^>]*>|class="dsw__tab is-current"[^>]*aria-current="page"`).test(r.text), `${path}?date=${d}: switcher marks the current tab`);
    }
}

// 2c) Starts/ends letter leaks + homepage vowel law. The whole-word check
// above cannot see "starts with the letter X" — a first/last-letter leak
// that gives away clue steps 3/4. Checked on the live-date surfaces only:
// archive/past-answers legitimately describe finished puzzles this way.
for (const path of ["/", "/today-wordle-clue", "/today-wordle-difficulty", ...live.flatMap((d) => [`/?date=${d}`, `/today-wordle-clue?date=${d}`, `/today-wordle-difficulty?date=${d}`])]) {
    const r = await get(path);
    if (r.status !== 200) {
        report(false, `${path}: status 200 (starts/ends check)`, `got ${r.status}`);
        continue;
    }
    const text = stripTags(r.text);
    for (const [d, word] of answers) {
        report(!new RegExp(`starts with the letter ${word[0]}\\b`, "i").test(text), `${path}: no starts-with leak of ${d} first letter`);
        report(!new RegExp(`ends with the letter ${word[4]}\\b`, "i").test(text), `${path}: no ends-with leak of ${d} last letter`);
    }
}
for (const path of ["/", ...live.map((d) => `/?date=${d}`)]) {
    const r = await get(path);
    report(r.status === 200 && !/\bvowels?\b/i.test(r.text), `${path}: homepage HTML has no "vowel" word`);
}

// 2d) Legacy aliases 301 to their canonicals (www->apex is an edge rule,
// verified separately against the live host).
for (const [path, dest] of [
    ["/today-wordle-hint", "/"],
    ["/SolverTool", "/wordle-solver"],
    ["/today", "/"],
    ["/today-wordle", "/"],
    ["/wordle-hint-today", "/"],
    ["/connections", "/connections-hint"],
    ["/blog/", "/blog"],
    ["/about/", "/about"],
    ["/wordle-stats/", "/wordle-stats"],
    ["/wordle-solver/", "/wordle-solver"],
]) {
    const r = await get(path);
    const loc = (r.location || "").replace(/^https?:\/\/[^/]+/, "").split("?")[0];
    report(r.status === 301 && loc === dest, `legacy ${path}: 301 to ${dest}`, `got ${r.status} ${r.location || ""}`);
}

// 3) Dated pages for live dates redirect to the homepage for that date.
for (const d of live) {
    const r = await get(`/wordle-hint-${puzzleNumber(d)}-${d}`);
    report(r.status === 302 && (r.location || "").endsWith(`/?date=${d}`), `/wordle-hint-${puzzleNumber(d)}-${d}: 302 to /?date=${d}`, `got ${r.status} ${r.location || ""}`);
}

// 4) Clue content stays answer-free; the clue-only API refuses the answer.
for (const [d, word] of answers) {
    for (const n of [1, 2, 5]) {
        const r = await get(`/api/today?date=${d}&n=${n}`, { json: true });
        let body = null;
        try { body = JSON.parse(r.text); } catch {}
        const clues = body?.clues || [];
        const only = clues.length === 1 && clues[0].n === n;
        report(r.status === 200 && only, `/api/today?date=${d}&n=${n}: returns only clue ${n}`);
        report(!r.text.toLowerCase().includes(word) && !("answer" in (body || {})), `/api/today?date=${d}&n=${n}: answer-free`);
    }
    const c = await get(`/api/today?date=${d}&clues=1&n=6`, { json: true });
    report(c.status === 404, `/api/today?date=${d}&clues=1&n=6: 404`, `got ${c.status}`);
    const a = await get(`/api/today?date=${d}&n=6`, { json: true });
    report((a.cache || "").includes("private"), `/api/today?date=${d}&n=6: Cache-Control private`);
    const dd = await get(`/api/day?date=${d}&n=6`, { json: true });
    report((dd.cache || "").includes("private"), `/api/day?date=${d}&n=6: Cache-Control private`, dd.cache || "none");
}
{
    const r = await get(`/api/today?clues=1&n=6`, { json: true });
    report(r.status === 404, `/api/today?clues=1&n=6: 404`, `got ${r.status}`);
    // Bare /api/today (no params): clues 1-5 only, never the answer.
    const bare = await get(`/api/today`, { json: true });
    let bareBody = null;
    try { bareBody = JSON.parse(bare.text); } catch {}
    const bareSteps = (bareBody?.clues || []).map((c) => c.n);
    report(bare.status === 200 && JSON.stringify(bareSteps) === "[1,2,3,4,5]", `/api/today (bare): returns only clues 1-5`, `status ${bare.status} steps ${bareSteps}`);
    report(!("answer" in (bareBody || {})), `/api/today (bare): no answer field`);
    for (const [d, word] of answers) {
        report(!bare.text.toLowerCase().includes(word), `/api/today (bare): free of ${d} answer`);
    }
    const o = await get(`/api/today?date=${shift(minDate, -1)}`, { json: true });
    report(o.status === 400, `/api/today?date=<before window>: 400`, `got ${o.status}`);
    const f = await get(`/api/today?date=${shift(maxDate, 1)}`, { json: true });
    report(f.status === 400, `/api/today?date=<after window>: 400`, `got ${f.status}`);
    const p = await get(`/api/day?date=${shift(minDate, -2)}&n=1`, { json: true });
    report(p.status === 200 && (p.cache || "").includes("public"), `/api/day?date=<finished>&n=1: 200, public cache`, `got ${p.status} ${p.cache || ""}`);
    const fut = await get(`/api/day?date=${shift(maxDate, 1)}`, { json: true });
    report(fut.status === 400, `/api/day?date=<after window>: 400`, `got ${fut.status}`);
}

console.log(`\n${failures ? "FAIL" : "PASS"}: ${passes} passed, ${failures} failed (live dates: ${live.join(", ")})`);
process.exit(failures ? 1 : 0);
