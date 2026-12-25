/** What the background script learns from LeetCode's own requests. */
export interface DetectedSubmission {
  submissionId: string;
  slug: string;
  lang: string;
  code: string;
}

export interface Problem {
  title: string;
  difficulty: string;
  statement: string;
  topics: string[];
}

export interface Verdict {
  accepted: boolean;
  /** LeetCode's wording, e.g. "Wrong Answer". */
  status: string;
  passed: number | null;
  total: number | null;
  failingInput: string | null;
  expected: string | null;
  actual: string | null;
  /** Compiler message or stack trace. */
  error: string | null;
  runtime: string | null;
  runtimePercentile: number | null;
  memory: string | null;
  memoryPercentile: number | null;
}

/** Everything one review conversation is about. */
export interface SubmissionContext {
  submission: DetectedSubmission;
  problem: Problem;
  verdict: Verdict;
}
