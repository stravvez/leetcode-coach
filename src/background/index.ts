import { addToHistory, findPatterns, loadHistory } from "../shared/history";
import { ASK_PORT, type AnswerMessage, type AskMessage, type SubmissionMessage } from "../shared/protocol";
import { loadSettings } from "../shared/settings";
import { splitTag } from "../shared/tag";
import type { SubmissionContext } from "../shared/types";
import { SubmissionDetector } from "./detector";
import { GeminiProvider } from "./gemini";
import { LlmError } from "./llm";
import { submissionMessage, systemPrompt } from "./prompts";

const detector = new SubmissionDetector();
const submitFilter = { urls: matchPatterns("/problems/*/submit/*") };
const checkFilter = { urls: matchPatterns("/submissions/detail/*/check/*") };

// Match patterns can't contain a port, which only the local test build has.
function matchPatterns(path: string): string[] {
  const { protocol, hostname } = new URL(__LEETCODE_ORIGIN__);
  return [`${protocol}//${hostname}${path}`];
}

browser.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (details.method !== "POST" || isContest(details.originUrl)) return;
    detector.onSubmit(details.tabId, details.requestId, details.url, decodeBody(details.requestBody));
  },
  submitFilter,
  ["requestBody"],
);

browser.webRequest.onCompleted.addListener((details) => {
  if (details.statusCode >= 400) detector.onSubmitFailed(details.tabId, details.requestId);
}, submitFilter);

browser.webRequest.onErrorOccurred.addListener((details) => {
  detector.onSubmitFailed(details.tabId, details.requestId);
}, submitFilter);

browser.webRequest.onBeforeRequest.addListener((details) => {
  const submission = detector.onCheck(details.tabId, details.url);
  if (!submission) return;
  const message: SubmissionMessage = { type: "submission", submission };
  browser.tabs.sendMessage(details.tabId, message).catch((error) => {
    // Normal for a tab that was open before the extension was installed.
    console.warn("LeetCode Coach: reload the LeetCode tab to enable reviews.", error);
  });
}, checkFilter);

browser.tabs.onRemoved.addListener((tabId) => detector.forgetTab(tabId));

browser.action.onClicked.addListener(() => void browser.runtime.openOptionsPage());

browser.runtime.onMessage.addListener((message: { type?: string }) => {
  if (message.type === "open-settings") void browser.runtime.openOptionsPage();
});

browser.runtime.onConnect.addListener((port) => {
  if (port.name !== ASK_PORT) return;
  const abort = new AbortController();
  // Closing the panel or submitting again disconnects, which cancels the request.
  port.onDisconnect.addListener(() => abort.abort());
  port.onMessage.addListener((raw) => {
    const message = raw as AskMessage;
    // Pings need no answer: receiving one resets Firefox's idle timer, which
    // would otherwise stop this script during a long answer.
    if (message.type === "ask") void answer(port, message, abort.signal);
  });
});

async function answer(
  port: browser.runtime.Port,
  { context, turns }: Extract<AskMessage, { type: "ask" }>,
  signal: AbortSignal,
): Promise<void> {
  const send = (message: AnswerMessage) => {
    if (!signal.aborted) port.postMessage(message);
  };
  try {
    const { apiKey, model } = await loadSettings();
    if (!apiKey) throw new LlmError("Add your free Gemini API key to get reviews.", true);
    // Without this submission, or its own review would count as an earlier mistake.
    const { submissionId } = context.submission;
    const past = (await loadHistory()).filter((entry) => entry.submissionId !== submissionId);
    const stream = new GeminiProvider(apiKey, model).stream({
      system: systemPrompt(context.verdict),
      turns: [{ role: "user", text: submissionMessage(context, findPatterns(past)) }, ...turns],
      signal,
    });
    let review = "";
    for await (const text of stream) {
      review += text;
      send({ type: "delta", text });
    }
    if (turns.length === 0) await remember(context, review);
    send({ type: "done" });
  } catch (error) {
    if (signal.aborted) return;
    console.error("LeetCode Coach:", error);
    const known = error instanceof LlmError;
    send({
      type: "error",
      message: known ? error.message : "Something went wrong while reading Gemini's answer. Try again.",
      needsSettings: known && error.needsSettings,
    });
  }
}

function remember({ submission, problem, verdict }: SubmissionContext, review: string): Promise<void> {
  return addToHistory({
    submissionId: submission.submissionId,
    slug: submission.slug,
    title: problem.title,
    status: verdict.status,
    at: Date.now(),
    ...splitTag(review, true).tag,
  });
}

function isContest(originUrl: string | undefined): boolean {
  return originUrl !== undefined && new URL(originUrl).pathname.startsWith("/contest/");
}

function decodeBody(body: { raw?: { bytes?: ArrayBuffer }[] } | null | undefined): string {
  const decoder = new TextDecoder();
  const parts = (body?.raw ?? []).map((part) => decoder.decode(part.bytes, { stream: true }));
  return parts.join("") + decoder.decode();
}
