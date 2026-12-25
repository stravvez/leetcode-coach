import type { DetectedSubmission, SubmissionContext } from "./types";

export interface Turn {
  role: "user" | "model";
  text: string;
}

/** Background to page: a new submission started. */
export interface SubmissionMessage {
  type: "submission";
  submission: DetectedSubmission;
}

/** Page to background, over a port named "ask". */
export type AskMessage =
  | { type: "ask"; context: SubmissionContext; turns: Turn[] }
  | { type: "ping" };

/** Background to page, over the same port. */
export type AnswerMessage =
  | { type: "delta"; text: string }
  | { type: "done" }
  | { type: "error"; message: string; needsSettings: boolean };

export const ASK_PORT = "ask";
