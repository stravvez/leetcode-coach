// @vitest-environment jsdom
import { expect, test } from "vitest";
import { htmlToText, parseVerdict } from "../src/content/leetcode";

test("keeps exponents in constraints", () => {
  expect(htmlToText("<ul>\n\t<li><code>2 &lt;= n &lt;= 10<sup>4</sup></code></li>\n</ul>")).toBe(
    "- 2 <= n <= 10^4",
  );
});

test("is pending until LeetCode finishes", () => {
  expect(parseVerdict({ state: "PENDING" })).toBeNull();
  expect(parseVerdict({ state: "STARTED" })).toBeNull();
});

test("reads a wrong answer", () => {
  const verdict = parseVerdict({
    state: "SUCCESS",
    status_code: 11,
    status_msg: "Wrong Answer",
    total_correct: 3,
    total_testcases: 63,
    input_formatted: "[3,3], 6",
    code_output: "[0,0]",
    expected_output: "[0,1]",
    runtime_percentile: null,
  });
  expect(verdict).toMatchObject({
    accepted: false,
    status: "Wrong Answer",
    passed: 3,
    total: 63,
    failingInput: "[3,3], 6",
    actual: "[0,0]",
    expected: "[0,1]",
    runtimePercentile: null,
  });
});

test("prefers the full compiler message", () => {
  const verdict = parseVerdict({
    state: "SUCCESS",
    status_code: 20,
    status_msg: "Compile Error",
    compile_error: "short",
    full_compile_error: "Line 3: full",
  });
  expect(verdict?.error).toBe("Line 3: full");
});

test("recognises accepted", () => {
  expect(parseVerdict({ state: "SUCCESS", status_code: 10, status_msg: "Accepted" })?.accepted).toBe(true);
});
