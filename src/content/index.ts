import type { SubmissionMessage, Turn } from "../shared/protocol";
import { splitTag } from "../shared/tag";
import type { DetectedSubmission, SubmissionContext } from "../shared/types";
import { ask, AskError } from "./ask";
import { loadContext } from "./leetcode";
import { Panel } from "./panel";

const SOLUTION_REQUEST = "Show me the full solution, and explain how it works step by step.";

interface Conversation {
  context: SubmissionContext;
  /** Everything after the submission itself. Starts with the model's review. */
  turns: Turn[];
  abort: AbortController;
}

let abort = new AbortController();
let conversation: Conversation | null = null;

const panel = new Panel({
  onQuestion: (text) => void followUp(text),
  onSolution: async () => {
    if (await followUp(SOLUTION_REQUEST)) panel.setSolutionLabel(null);
  },
  onSettings: () => void browser.runtime.sendMessage({ type: "open-settings" }),
});

browser.runtime.onMessage.addListener((message: SubmissionMessage) => {
  if (message.type === "submission") void review(message.submission);
});

async function review(submission: DetectedSubmission): Promise<void> {
  // A new submission replaces the old conversation, even one still being written.
  abort.abort();
  const current = (abort = new AbortController());
  conversation = null;
  panel.start(submission.slug);

  let context: SubmissionContext;
  try {
    context = await loadContext(submission, current.signal);
  } catch (error) {
    if (!current.signal.aborted) panel.addError(messageOf(error), false, () => void review(submission));
    return;
  }
  if (current.signal.aborted) return;

  const { verdict, problem } = context;
  const tests = verdict.total !== null && !verdict.accepted ? `, ${verdict.passed ?? 0} of ${verdict.total} tests` : "";
  panel.setTitle(problem.title);
  panel.setStatus(verdict.status + tests, verdict.accepted ? "good" : "bad");

  const chat: Conversation = { context, turns: [], abort: current };
  conversation = chat;
  if (await answer(chat, [])) {
    const { optimal } = splitTag(chat.turns[0]!.text, true).tag;
    if (!verdict.accepted) {
      panel.setSolutionLabel("Show solution");
    } else if (optimal) {
      panel.setStatus("Accepted, optimal approach", "good");
    } else {
      if (optimal === false) panel.setStatus("Accepted, but there is a better approach", "good");
      panel.setSolutionLabel("Show optimal solution");
    }
  }
}

async function followUp(text: string): Promise<boolean> {
  if (!conversation) return false;
  panel.addQuestion(text);
  return answer(conversation, [{ role: "user", text }]);
}

/** Streams one answer. Turns are recorded only on success, so a retry starts clean. */
async function answer(chat: Conversation, question: Turn[]): Promise<boolean> {
  const { signal } = chat.abort;
  panel.setChatEnabled(false);
  const view = panel.addAnswer();
  // Only the review, which has no question before it, starts with a tag line.
  const visible = (text: string, finished: boolean) =>
    question.length === 0 ? splitTag(text, finished).body : text;
  try {
    const text = await ask(chat.context, [...chat.turns, ...question], signal, (soFar) =>
      view.setText(visible(soFar, false)),
    );
    view.setText(visible(text, true));
    chat.turns.push(...question, { role: "model", text });
    panel.setChatEnabled(true);
    return true;
  } catch (error) {
    if (signal.aborted) return false;
    view.remove();
    return new Promise((resolve) => {
      const needsSettings = error instanceof AskError && error.needsSettings;
      panel.addError(messageOf(error), needsSettings, () => resolve(answer(chat, question)));
      // After a failed follow-up the student can still ask something else.
      panel.setChatEnabled(chat.turns.length > 0);
    });
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}
