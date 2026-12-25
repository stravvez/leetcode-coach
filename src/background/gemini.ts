import { LlmError, type LlmProvider, type LlmRequest } from "./llm";
import { sseData } from "./sse";

interface GeminiChunk {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: GeminiError;
}

interface GeminiError {
  code?: number;
  message?: string;
  details?: { "@type"?: string; reason?: string; retryDelay?: string }[];
}

export class GeminiProvider implements LlmProvider {
  constructor(
    private apiKey: string,
    private model: string,
  ) {}

  async *stream({ system, turns, signal }: LlmRequest): AsyncIterable<string> {
    const url = `${__GEMINI_ORIGIN__}/v1beta/models/${this.model}:streamGenerateContent?alt=sse`;
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        // In a header rather than ?key=, so the key never ends up in a logged URL.
        headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: turns.map(({ role, text }) => ({ role, parts: [{ text }] })),
        }),
        signal,
      });
    } catch (error) {
      if (signal.aborted) throw error;
      throw new LlmError("Couldn't reach Gemini. Check your connection and that access is allowed in settings.", true);
    }

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: GeminiError };
      throw toLlmError(response.status, body.error);
    }

    let sawText = false;
    for await (const data of sseData(response.body!)) {
      const chunk = JSON.parse(data) as GeminiChunk;
      if (chunk.error) throw toLlmError(chunk.error.code ?? 500, chunk.error);
      if (chunk.promptFeedback?.blockReason) {
        throw new LlmError(`Gemini refused this request (${chunk.promptFeedback.blockReason}).`);
      }
      const candidate = chunk.candidates?.[0];
      for (const part of candidate?.content?.parts ?? []) {
        if (part.text && !part.thought) {
          sawText = true;
          yield part.text;
        }
      }
      const reason = candidate?.finishReason;
      if (reason && reason !== "STOP") throw new LlmError(`Gemini stopped early (${reason}). Try again.`);
    }
    if (!sawText) throw new LlmError("Gemini returned an empty answer. Try again.");
  }
}

export function toLlmError(status: number, error?: GeminiError): LlmError {
  const details = error?.details ?? [];
  // Google answers a bad key with 400, so the status alone can't identify it.
  if (status === 401 || status === 403 || details.some((d) => d.reason === "API_KEY_INVALID")) {
    return new LlmError("Gemini rejected your API key. Check it in settings.", true);
  }
  if (status === 429) {
    const delay = details.find((d) => d.retryDelay)?.retryDelay;
    const when = delay ? `Google suggests retrying in ${delay}.` : "Wait a minute and retry.";
    return new LlmError(`You've hit Gemini's free limit. ${when} You can also switch model in settings.`, true);
  }
  if (status === 404) {
    return new LlmError("This Gemini model isn't available to your key. Pick another in settings.", true);
  }
  if (status >= 500) return new LlmError("Gemini is overloaded or down. Try again shortly.");
  return new LlmError(`Gemini error ${status}: ${error?.message ?? "unknown"}`);
}
