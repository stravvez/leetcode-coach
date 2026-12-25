import { expect, test } from "vitest";
import { findPatterns, type HistoryEntry } from "../src/shared/history";
import { splitTag, type Mistake } from "../src/shared/tag";

const entry = (title: string, mistake?: Mistake): HistoryEntry => ({
  submissionId: "1", slug: title, title, status: "Wrong Answer", at: 0, mistake,
});

test("a pattern needs two different problems", () => {
  expect(findPatterns([entry("A", "off-by-one"), entry("A", "off-by-one"), entry("B", "too-slow"), entry("C")])).toEqual([]);
});

test("sorts patterns by number of problems", () => {
  const history = [
    entry("A", "too-slow"), entry("B", "too-slow"),
    entry("A", "off-by-one"), entry("B", "off-by-one"), entry("C", "off-by-one"),
  ];
  expect(findPatterns(history)).toEqual([
    { mistake: "off-by-one", problems: ["A", "B", "C"] },
    { mistake: "too-slow", problems: ["A", "B"] },
  ]);
});

test("reads and hides the tag", () => {
  expect(splitTag("MISTAKE: off-by-one\n\n### Hi", true)).toEqual({ tag: { mistake: "off-by-one" }, body: "### Hi" });
  expect(splitTag("OPTIMAL: no\nText", true)).toEqual({ tag: { optimal: false }, body: "Text" });
});

test("never flashes a half-streamed tag", () => {
  for (const partial of ["", "MIS", "MISTAKE: off-b"]) expect(splitTag(partial, false).body).toBe("");
  expect(splitTag("### What", false).body).toBe("### What");
});

test("keeps the review when the model ignores the format", () => {
  expect(splitTag("### Verdict\nFine", true)).toEqual({ tag: {}, body: "### Verdict\nFine" });
  expect(splitTag("MISTAKE: made-up-name\nText", true)).toEqual({ tag: {}, body: "Text" });
});
