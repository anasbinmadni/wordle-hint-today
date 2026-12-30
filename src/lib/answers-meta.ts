/**
 * Coverage of the bundled answers.json snapshot. Keep in step with the
 * file's last row whenever it is refreshed: pages that cite the statistics
 * snapshot (past-answers, difficulty) read the through-date from here
 * instead of hard-coding it, and the solver fetches every finished puzzle
 * after this date live, so its pool never goes stale between refreshes.
 */
export const ANSWERS_SNAPSHOT_THROUGH = "2026-12-28";
export const ANSWERS_SNAPSHOT_LAST_NUMBER = 2018;
export const ANSWERS_SNAPSHOT_COUNT = 2019;
