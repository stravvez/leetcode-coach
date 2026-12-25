/**
 * Yields the data of each server-sent event. Network chunks can split an event
 * (or even one character) anywhere, so we buffer until a blank line ends it.
 */
export async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const bytes of body) {
    buffer += decoder.decode(bytes, { stream: true });
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop()!;
    for (const event of events) {
      const data = eventData(event);
      if (data) yield data;
    }
  }
  const last = eventData(buffer + decoder.decode());
  if (last) yield last;
}

function eventData(event: string): string {
  return event
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
}
