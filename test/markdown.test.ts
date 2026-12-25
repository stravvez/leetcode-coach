// @vitest-environment jsdom
import { expect, test } from "vitest";
import { renderMarkdown } from "../src/content/markdown";

function html(source: string): string {
  const div = document.createElement("div");
  div.append(renderMarkdown(source));
  return div.innerHTML;
}

test("renders headings, bold, code and lists", () => {
  expect(html("### Trace\nUse `i`, **not `j`**.\n\n1. one\n2. two")).toBe(
    "<h3>Trace</h3><p>Use <code>i</code>, <strong>not <code>j</code></strong>.</p><ol start=\"1\"><li>one</li><li>two</li></ol>",
  );
});

test("shows HTML from the model as text", () => {
  expect(html("<img src=x onerror=alert(1)>")).toBe("<p>&lt;img src=x onerror=alert(1)&gt;</p>");
});

test("leaves code alone, even before the closing fence arrives", () => {
  expect(html("```cpp\nint **p;\n# x")).toBe("<pre><code>int **p;\n# x</code></pre>");
});

test("keeps numbering across a code block", () => {
  expect(html("1. a\n   ```\n   x\n     y\n   ```\n2. b")).toBe(
    '<ol start="1"><li>a</li></ol><pre><code>x\n  y</code></pre><ol start="2"><li>b</li></ol>',
  );
});
