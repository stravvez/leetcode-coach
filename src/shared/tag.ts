/** A closed list, so the same mistake always gets the same name and can be counted. */
export const MISTAKES = [
  "off-by-one",
  "missed-edge-case",
  "wrong-algorithm",
  "too-slow",
  "too-much-memory",
  "wrong-data-structure",
  "state-not-updated",
  "integer-overflow",
  "invalid-access",
  "infinite-loop-or-recursion",
  "misread-problem",
  "syntax-or-types",
  "other",
] as const;

export type Mistake = (typeof MISTAKES)[number];

export interface ReviewTag {
  mistake?: Mistake;
  optimal?: boolean;
}

/**
 * Splits a review into its first-line tag and the text to show. While the first
 * line is still streaming in, it shows nothing rather than flashing half a tag.
 */
export function splitTag(review: string, finished: boolean): { tag: ReviewTag; body: string } {
  const text = review.trimStart();
  const end = text.indexOf("\n");
  if (end === -1 && !finished) {
    const couldBeTag = ["MISTAKE:", "OPTIMAL:"].some((name) => name.startsWith(text) || text.startsWith(name));
    return { tag: {}, body: couldBeTag ? "" : text };
  }
  const firstLine = end === -1 ? text : text.slice(0, end);
  const match = firstLine.match(/^(MISTAKE|OPTIMAL):\s*([a-z-]+)\s*$/i);
  // Models don't always follow the format. Then we lose the tag, never the review.
  if (!match) return { tag: {}, body: text };

  const body = end === -1 ? "" : text.slice(end + 1).trimStart();
  const value = match[2]!.toLowerCase();
  if (match[1]!.toUpperCase() === "OPTIMAL") {
    return { tag: value === "yes" ? { optimal: true } : value === "no" ? { optimal: false } : {}, body };
  }
  const mistake = MISTAKES.find((name) => name === value);
  return { tag: mistake ? { mistake } : {}, body };
}
