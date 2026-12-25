import type { DetectedSubmission, Problem, SubmissionContext, Verdict } from "../shared/types";

const POLL_MS = 1000;
const MAX_POLLS = 60;

const QUESTION_QUERY = `query coachQuestion($titleSlug: String!) {
  question(titleSlug: $titleSlug) { title difficulty content topicTags { name } }
}`;

export async function loadContext(
  submission: DetectedSubmission,
  signal: AbortSignal,
): Promise<SubmissionContext> {
  const [problem, verdict] = await Promise.all([
    fetchProblem(submission.slug, signal),
    waitForVerdict(submission.submissionId, signal),
  ]);
  return { submission, problem, verdict };
}

async function fetchProblem(slug: string, signal: AbortSignal): Promise<Problem> {
  const response = await fetch(`${__LEETCODE_ORIGIN__}/graphql/`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrftoken": csrfToken() },
    body: JSON.stringify({ query: QUESTION_QUERY, variables: { titleSlug: slug } }),
    signal,
  });
  if (!response.ok) throw new Error(`LeetCode didn't return the problem (HTTP ${response.status}).`);
  return parseProblem(await response.json());
}

async function waitForVerdict(id: string, signal: AbortSignal): Promise<Verdict> {
  for (let i = 0; i < MAX_POLLS; i++) {
    const response = await fetch(`${__LEETCODE_ORIGIN__}/submissions/detail/${id}/check/`, { signal });
    if (!response.ok) throw new Error(`LeetCode didn't return the verdict (HTTP ${response.status}).`);
    const verdict = parseVerdict(await response.json());
    if (verdict) return verdict;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    signal.throwIfAborted();
  }
  throw new Error("LeetCode took too long to judge this submission.");
}

function csrfToken(): string {
  return document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1] ?? "";
}

export function parseProblem(json: any): Problem {
  const question = json?.data?.question;
  if (!question) throw new Error("LeetCode returned no data for this problem.");
  return {
    title: String(question.title ?? ""),
    difficulty: String(question.difficulty ?? ""),
    statement: htmlToText(String(question.content ?? "")),
    topics: (question.topicTags ?? []).map((tag: { name: string }) => tag.name),
  };
}

/** Returns null while LeetCode is still judging. */
export function parseVerdict(json: any): Verdict | null {
  if (json?.state !== "SUCCESS") return null;
  const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);
  const number = (value: unknown) => (typeof value === "number" ? value : null);
  return {
    accepted: json.status_code === 10,
    status: text(json.status_msg) ?? "Unknown",
    passed: number(json.total_correct),
    total: number(json.total_testcases),
    failingInput: text(json.input_formatted) ?? text(json.last_testcase),
    expected: text(json.expected_output),
    actual: text(json.code_output),
    error:
      text(json.full_compile_error) ??
      text(json.compile_error) ??
      text(json.full_runtime_error) ??
      text(json.runtime_error),
    runtime: text(json.status_runtime),
    runtimePercentile: number(json.runtime_percentile),
    memory: text(json.status_memory),
    memoryPercentile: number(json.memory_percentile),
  };
}

/** Plain text that keeps exponents: 10<sup>4</sup> must become 10^4, not 104. */
export function htmlToText(html: string): string {
  // DOMParser documents are inert: scripts don't run and images don't load.
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("sup").forEach((el) => el.replaceWith(`^${el.textContent}`));
  doc.querySelectorAll("sub").forEach((el) => el.replaceWith(`_${el.textContent}`));
  doc.querySelectorAll("li").forEach((el) => el.prepend("- "));
  return (doc.body.textContent ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
