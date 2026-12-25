import { ASK_PORT, type AnswerMessage, type AskMessage, type Turn } from "../shared/protocol";
import type { SubmissionContext } from "../shared/types";

const PING_MS = 15_000;

export class AskError extends Error {
  constructor(
    message: string,
    readonly needsSettings = false,
  ) {
    super(message);
  }
}

/** Sends one question to the background script. Resolves with the full answer. */
export function ask(
  context: SubmissionContext,
  turns: Turn[],
  signal: AbortSignal,
  onText: (textSoFar: string) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const port = browser.runtime.connect({ name: ASK_PORT });
    const post = (message: AskMessage) => port.postMessage(message);
    const ping = setInterval(() => post({ type: "ping" }), PING_MS);
    let text = "";

    const finish = (settle: () => void) => {
      clearInterval(ping);
      port.disconnect();
      settle();
    };
    signal.addEventListener("abort", () => finish(() => reject(signal.reason)), { once: true });
    port.onDisconnect.addListener(() =>
      finish(() => reject(new AskError("Lost contact with the extension. Reload this page and submit again."))),
    );
    port.onMessage.addListener((raw) => {
      const message = raw as AnswerMessage;
      if (message.type === "delta") onText((text += message.text));
      else if (message.type === "done") finish(() => resolve(text));
      else finish(() => reject(new AskError(message.message, message.needsSettings)));
    });
    post({ type: "ask", context, turns });
  });
}
