import type { APIRoute } from "astro";
import answersData from "../../lib/answers.json";
import { latestFinishedDate } from "../../lib/daily";

export const prerender = false;

/**
 * Single-word checker: was this word already a past answer, is it an
 * English dictionary word, or is it probably not accepted?
 *
 * SPOILER LAW: this route never consults today's puzzle (no getDaily /
 * getToday / NYT fetch). The past-answer lookup is filtered to finished
 * puzzles only (date <= latestFinishedDate()), so even if answers.json
 * one day contains a live or future entry, it cannot be returned here.
 * A typed live answer therefore gets exactly the same response as any
 * other dictionary word: "dictionary-word", with no occurrence.
 *
 * Honesty: the repo holds a past-answers list, not Wordle's accepted-
 * guess dictionary (which is not published). A dictionary hit is
 * reported as "likely a valid guess", never as a guarantee.
 */

interface AnswerEntry {
    date: string;
    number: number;
    solution: string;
}

const json = (status: number, body: unknown, cache: string) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", "Cache-Control": cache },
    });

export const GET: APIRoute = async ({ url }) => {
    const raw = url.searchParams.get("word") ?? "";
    if (!/^[A-Za-z]{5}$/.test(raw)) {
        return json(400, { error: "Enter exactly five letters A-Z." }, "no-store");
    }
    const word = raw.toUpperCase();

    const finishedThrough = latestFinishedDate();
    const finished = (answersData as AnswerEntry[]).filter((a) => a.date <= finishedThrough);
    const pastAnswersThrough = finished.reduce((max, a) => (a.date > max ? a.date : max), "");
    const coverage = { pastAnswersThrough, pastAnswerCount: finished.length };

    const occurrences = finished
        .filter((a) => a.solution === word)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((a) => ({ number: a.number, date: a.date }));

    if (occurrences.length > 0) {
        return json(200, { word, status: "past-answer", occurrences, ...coverage }, "public, max-age=3600");
    }

    // Not a past answer: is it at least an English word? Same dictionary
    // source the meaning clue uses (lib/meaning.ts), server-side only —
    // the site CSP allows the browser to fetch same-origin only.
    let status: "dictionary-word" | "not-found" | "unknown" = "unknown";
    try {
        const res = await fetch(
            `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`,
            {
                headers: { Accept: "application/json" },
                signal: AbortSignal.timeout(3500),
            }
        );
        if (res.ok) status = "dictionary-word";
        else if (res.status === 404) status = "not-found";
    } catch {
        status = "unknown";
    }

    return json(
        200,
        { word, status, occurrences: [], ...coverage },
        status === "unknown" ? "no-store" : "public, max-age=3600"
    );
};
