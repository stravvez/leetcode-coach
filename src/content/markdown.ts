/**
 * Renders the small Markdown subset the prompt allows. It only ever creates
 * elements and text nodes, so HTML inside a model answer shows up as plain text.
 * It also accepts half-finished input, because it runs on every streamed piece.
 */
export function renderMarkdown(source: string): DocumentFragment {
  const root = document.createDocumentFragment();
  const lines = source.split(/\r?\n/);
  let list: HTMLElement | null = null;
  let paragraph: HTMLElement | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;

    const fence = line.match(/^(\s*)```/);
    if (fence) {
      const indent = fence[1]!.length;
      const code: string[] = [];
      while (++i < lines.length && !/^\s*```\s*$/.test(lines[i]!)) {
        const text = lines[i]!;
        // Drop the fence's own indentation, which it has inside a list item.
        code.push(text.slice(0, indent).trim() === "" ? text.slice(indent) : text);
      }
      const pre = document.createElement("pre");
      pre.appendChild(document.createElement("code")).textContent = code.join("\n");
      root.append(pre);
      list = paragraph = null;
      continue;
    }

    if (line.trim() === "") {
      paragraph = null;
      continue;
    }

    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      const h = document.createElement("h3");
      appendInline(h, heading[1]!);
      root.append(h);
      list = paragraph = null;
      continue;
    }

    const item = line.match(/^\s*(?:[-*]|(\d+)\.)\s+(.*)$/);
    if (item) {
      const tag = item[1] ? "OL" : "UL";
      if (!list || list.tagName !== tag) {
        list = document.createElement(tag);
        // Keeps the count right when a code block splits a numbered list.
        if (item[1]) list.setAttribute("start", item[1]);
        root.append(list);
      }
      const li = document.createElement("li");
      appendInline(li, item[2]!);
      list.append(li);
      paragraph = null;
      continue;
    }

    if (paragraph) {
      paragraph.append(" ");
    } else {
      paragraph = document.createElement("p");
      root.append(paragraph);
      list = null;
    }
    appendInline(paragraph, line.trim());
  }
  return root;
}

function appendInline(parent: HTMLElement, text: string): void {
  // split() with a capture group keeps the matched pieces in the result.
  for (const piece of text.split(/(`[^`]+`|\*\*.+?\*\*)/)) {
    if (/^`[^`]+`$/.test(piece)) {
      parent.appendChild(document.createElement("code")).textContent = piece.slice(1, -1);
    } else if (/^\*\*.+\*\*$/.test(piece)) {
      appendInline(parent.appendChild(document.createElement("strong")), piece.slice(2, -2));
    } else if (piece) {
      parent.append(piece);
    }
  }
}
