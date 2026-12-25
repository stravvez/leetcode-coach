import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { GeminiProvider, toLlmError } from "../src/background/gemini";
import { sseData } from "../src/background/sse";

beforeAll(() => vi.stubGlobal("__GEMINI_ORIGIN__", "https://gemini.test"));
afterEach(() => vi.restoreAllMocks());

function streamOf(text: string, size: number): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
      controller.close();
    },
  });
}

const chunk = (value: unknown) => `data: ${JSON.stringify(value)}\r\n\r\n`;
const textChunk = (text: string, extra = {}) =>
  chunk({ candidates: [{ content: { parts: [{ text, ...extra }] } }] });

async function run(body: string, size = 1000): Promise<string> {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(streamOf(body, size)));
  let result = "";
  const request = { system: "s", turns: [], signal: new AbortController().signal };
  for await (const text of new GeminiProvider("k", "m").stream(request)) result += text;
  return result;
}

test("reassembles events and characters split across network chunks", async () => {
  const events: string[] = [];
  for await (const data of sseData(streamOf("data: né→\r\n\r\ndata: b\n\n", 1))) events.push(data);
  expect(events).toEqual(["né→", "b"]);
});

test("joins text and hides thoughts", async () => {
  expect(await run(textChunk("secret", { thought: true }) + textChunk("Hel") + textChunk("lo"), 7)).toBe("Hello");
});

test("reports blocked, truncated and empty answers instead of ending quietly", async () => {
  await expect(run(chunk({ promptFeedback: { blockReason: "SAFETY" } }))).rejects.toThrow("refused");
  await expect(run(textChunk("a") + chunk({ candidates: [{ finishReason: "MAX_TOKENS" }] }))).rejects.toThrow(
    "stopped early",
  );
  await expect(run("")).rejects.toThrow("empty");
});

test("recognises a bad key even though Google sends 400", () => {
  const error = toLlmError(400, { details: [{ reason: "API_KEY_INVALID" }] });
  expect(error.needsSettings).toBe(true);
  expect(error.message).toContain("API key");
});

test("passes on the suggested wait when the quota is used up", () => {
  expect(toLlmError(429, { details: [{ retryDelay: "34s" }] }).message).toContain("34s");
});
