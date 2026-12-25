import { beforeEach, expect, test } from "vitest";
import { checkId, SubmissionDetector, submitSlug } from "../src/background/detector";

const submitUrl = "https://leetcode.com/problems/two-sum/submit/";
const checkUrl = (id: string) => `https://leetcode.com/submissions/detail/${id}/check/`;
const body = (code: string) => JSON.stringify({ lang: "cpp", question_id: "1", typed_code: code });

let detector: SubmissionDetector;
beforeEach(() => {
  detector = new SubmissionDetector();
});

test("joins the submit and the first check, once", () => {
  detector.onSubmit(1, "r1", submitUrl, body("A"));
  expect(detector.onCheck(1, checkUrl("100"))).toEqual({
    submissionId: "100",
    slug: "two-sum",
    lang: "cpp",
    code: "A",
  });
  expect(detector.onCheck(1, checkUrl("100"))).toBeNull();
});

test("a late poll of the old submission doesn't claim the new code", () => {
  detector.onSubmit(1, "r1", submitUrl, body("A"));
  detector.onCheck(1, checkUrl("100"));
  detector.onSubmit(1, "r2", submitUrl, body("B"));
  expect(detector.onCheck(1, checkUrl("100"))).toBeNull();
  expect(detector.onCheck(1, checkUrl("101"))?.code).toBe("B");
});

test("keeps tabs apart", () => {
  detector.onSubmit(1, "r1", submitUrl, body("A"));
  expect(detector.onCheck(2, checkUrl("100"))).toBeNull();
});

test("drops a rejected submit", () => {
  detector.onSubmit(1, "r1", submitUrl, body("A"));
  detector.onSubmitFailed(1, "r1");
  expect(detector.onCheck(1, checkUrl("100"))).toBeNull();
});

test("ignores malformed submit bodies", () => {
  detector.onSubmit(1, "r1", submitUrl, "not json");
  expect(detector.onCheck(1, checkUrl("100"))).toBeNull();
});

test("ignores contest submits and Run clicks", () => {
  expect(submitSlug("https://leetcode.com/contest/api/weekly-contest-400/problems/two-sum/submit/")).toBeNull();
  expect(checkId(checkUrl("runcode_1700000000.12_abc"))).toBeNull();
});
