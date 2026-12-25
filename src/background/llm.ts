import type { Turn } from "../shared/protocol";

export interface LlmRequest {
  system: string;
  turns: Turn[];
  signal: AbortSignal;
}

/** The only thing the rest of the extension knows about the model provider. */
export interface LlmProvider {
  stream(request: LlmRequest): AsyncIterable<string>;
}

/** An error whose message is written for the user. */
export class LlmError extends Error {
  constructor(
    message: string,
    readonly needsSettings = false,
  ) {
    super(message);
  }
}
