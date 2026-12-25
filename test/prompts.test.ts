import { expect, test } from "vitest";
import { submissionMessage, systemPrompt } from "../src/background/prompts";
import type { SubmissionContext, Verdict } from "../src/shared/types";

const verdict: Verdict = {
  accepted: false,
  status: "Wrong Answer",
  passed: 3,
  total: 63,
  failingInput: "x".repeat(100_000),
  expected: "[0,1]",
  actual: "[0,0]",
  error: null,
  runtime: null,
  runtimePercentile: null,
  memory: null,
  memoryPercentile: null,
};
const context: SubmissionContext = {
  submission: { submissionId: "1", slug: "two-sum", lang: "cpp", code: "int main(){}" },
  problem: { title: "Two Sum", difficulty: "Easy", statement: "Find two numbers." },
  verdict,
};

test("cuts huge failing inputs but never the student's code", () => {
  const message = submissionMessage(context);
  expect(message.length).toBeLessThan(6000);
  expect(message).toContain("96000 more characters");
  expect(message).toContain("int main(){}");
  expect(message).not.toContain("<error>");
});

test("failed and accepted submissions get different coaching", () => {
  expect(systemPrompt(verdict)).toContain("### Hints");
  expect(systemPrompt({ ...verdict, accepted: true })).toContain("### Complexity");
});
