/**
 * Generates src/lib/dictionary.json — the solver's candidate dictionary.
 *
 * Provenance (both MIT/ISC-licensed npm packages, pinned in devDependencies):
 *   - word-list@4.1.0 (SCOWL): decides which strings are real English words.
 *   - subtlex-word-frequencies@2.0.0 (SUBTLEX spoken-English corpus):
 *     decides which of those words are common enough to plausibly be a
 *     Wordle answer, and ranks them most-common first.
 *
 * Filter: exactly five lowercase letters, present in SCOWL, SUBTLEX count
 * >= 5 (of ~51M corpus words), minus a few spoken contractions that are
 * never written answers. Past Wordle answers are NOT removed here — the
 * solver page excludes them at request time (snapshot + every finished
 * puzzle), so the exclusion stays current without regenerating this file.
 *
 * Run manually after bumping either package: node scripts/generate-dictionary.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const scowlPath = require.resolve("word-list").replace(/index\.js$/, "words.txt");
const subtlex = require("subtlex-word-frequencies");

const freq = new Map();
for (const { word, count } of subtlex) {
    // Lowercase entries only: a word SUBTLEX only ever capitalises is a
    // proper noun (names, places), never a Wordle answer.
    if (/^[a-z]{5}$/.test(word)) freq.set(word, Math.max(freq.get(word) ?? 0, count));
}

const tier = (w) =>
    w.endsWith("s") && !/(ss|us|is)$/.test(w) ? 2 : w.endsWith("ed") ? 1 : 0;
const contractions = new Set(["gonna", "wanna", "gotta", "kinda", "sorta", "dunno", "doesn", "hasnt", "didnt", "isnt", "wasnt", "arent"]);
const words = readFileSync(scowlPath, "utf8")
    .split("\n")
    .filter((w) => /^[a-z]{5}$/.test(w) && (freq.get(w) ?? 0) >= 5 && !contractions.has(w))
    // Rank: commonest first, but simple plurals / third-person -s forms
    // (almost never answers) and -ed forms sink below plain words.
    .sort((a, b) => tier(a) - tier(b) || freq.get(b) - freq.get(a) || a.localeCompare(b))
    .map((w) => w.toUpperCase());

writeFileSync(new URL("../src/lib/dictionary.json", import.meta.url), JSON.stringify(words) + "\n");
console.log(`dictionary.json: ${words.length} words`);
