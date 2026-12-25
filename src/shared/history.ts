import type { Mistake, ReviewTag } from "./tag";

const KEY = "history";
const MAX_ENTRIES = 200;

export interface HistoryEntry extends ReviewTag {
  submissionId: string;
  slug: string;
  title: string;
  status: string;
  /** Milliseconds since 1970. */
  at: number;
}

export interface Pattern {
  mistake: Mistake;
  problems: string[];
}

export async function loadHistory(): Promise<HistoryEntry[]> {
  const saved = (await browser.storage.local.get(KEY))[KEY];
  return Array.isArray(saved) ? (saved as HistoryEntry[]) : [];
}

export async function addToHistory(entry: HistoryEntry): Promise<void> {
  const history = await loadHistory();
  await browser.storage.local.set({ [KEY]: [...history, entry].slice(-MAX_ENTRIES) });
}

export async function clearHistory(): Promise<void> {
  await browser.storage.local.remove(KEY);
}

/**
 * Mistakes made on at least two different problems, most widespread first.
 * Counting problems rather than submissions stops five failed attempts at one
 * problem from looking like a habit.
 */
export function findPatterns(history: HistoryEntry[]): Pattern[] {
  const problemsByMistake = new Map<Mistake, Set<string>>();
  for (const { mistake, title } of history) {
    if (!mistake || mistake === "other") continue;
    const problems = problemsByMistake.get(mistake) ?? new Set();
    problemsByMistake.set(mistake, problems.add(title));
  }
  return [...problemsByMistake]
    .map(([mistake, problems]) => ({ mistake, problems: [...problems] }))
    .filter(({ problems }) => problems.length >= 2)
    .sort((a, b) => b.problems.length - a.problems.length);
}
