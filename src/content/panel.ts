import { renderMarkdown } from "./markdown";
import css from "./panel.css";

export interface PanelEvents {
  onQuestion(text: string): void;
  onSolution(): void;
  onSettings(): void;
}

/** The view. It knows how to draw, and reports clicks; index.ts decides what they mean. */
export class Panel {
  private host = document.createElement("div");
  private root = el("div", "root");
  private panel = el("section", "panel");
  private reopen = el("button", "reopen", "Coach");
  private title = el("div", "title");
  private status = el("div", "status");
  private log = el("div", "log");
  private solution = el("button", "solution", "Show solution");
  private input = el("textarea");
  private sendButton = el("button", "primary", "Ask");

  constructor(private events: PanelEvents) {
    const header = el("header");
    const heading = el("div", "heading");
    heading.append(this.title, this.status);
    const settings = el("button", "plain", "Settings");
    const close = el("button", "plain", "Hide");
    header.append(heading, settings, close);

    const footer = el("footer");
    const form = el("form");
    form.append(this.input, this.sendButton);
    footer.append(this.solution, form);

    this.panel.setAttribute("aria-label", "LeetCode Coach");
    this.log.setAttribute("role", "log");
    this.log.tabIndex = 0;
    this.input.placeholder = "Ask a follow-up";
    this.input.setAttribute("aria-label", "Ask a follow-up");
    for (const button of [this.reopen, this.solution, settings, close]) button.type = "button";

    this.panel.append(header, this.log, footer);
    this.root.append(this.panel, this.reopen);
    const style = el("style");
    style.textContent = css;
    this.host.attachShadow({ mode: "open" }).append(style, this.root);

    settings.addEventListener("click", () => events.onSettings());
    close.addEventListener("click", () => this.setOpen(false));
    this.reopen.addEventListener("click", () => this.setOpen(true));
    this.solution.addEventListener("click", () => events.onSolution());
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.submitQuestion();
    });
    this.input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        this.submitQuestion();
      }
    });
    // Typing here must not trigger LeetCode's keyboard shortcuts.
    for (const type of ["keydown", "keyup", "keypress"]) {
      this.host.addEventListener(type, (event) => event.stopPropagation());
    }
    makeDraggable(this.panel, header);
  }

  /** Clears the panel for a new submission and shows it. */
  start(title: string): void {
    if (!this.host.isConnected) document.body.append(this.host);
    this.root.dataset.theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
    this.title.textContent = title;
    this.setStatus("Waiting for LeetCode's verdict");
    this.log.replaceChildren();
    this.input.value = "";
    this.setChatEnabled(false);
    this.setSolutionLabel(null);
    this.setOpen(true);
  }

  setTitle(title: string): void {
    this.title.textContent = title;
  }

  setStatus(text: string, tone: "good" | "bad" | "" = ""): void {
    this.status.textContent = text;
    this.status.dataset.tone = tone;
  }

  setChatEnabled(enabled: boolean): void {
    this.input.disabled = this.sendButton.disabled = this.solution.disabled = !enabled;
  }

  /** null hides the button. */
  setSolutionLabel(label: string | null): void {
    this.solution.hidden = label === null;
    this.solution.textContent = label ?? "";
  }

  addQuestion(text: string): void {
    this.log.querySelectorAll(".error").forEach((box) => box.remove());
    this.log.append(el("div", "question", text));
    this.log.scrollTop = this.log.scrollHeight;
  }

  /** Adds an answer that is still being written. */
  addAnswer(): AnswerView {
    const view = new AnswerView(this.log);
    this.log.append(view.element);
    this.log.scrollTop = this.log.scrollHeight;
    return view;
  }

  addError(message: string, needsSettings: boolean, onRetry: () => void): void {
    const box = el("div", "error");
    box.setAttribute("role", "alert");
    const buttons = el("div", "buttons");
    const retry = el("button", "", "Retry");
    retry.addEventListener("click", () => {
      box.remove();
      onRetry();
    });
    buttons.append(retry);
    if (needsSettings) {
      const settings = el("button", "", "Open settings");
      settings.addEventListener("click", () => this.events.onSettings());
      buttons.append(settings);
    }
    box.append(el("div", "", message), buttons);
    this.log.append(box);
    this.log.scrollTop = this.log.scrollHeight;
  }

  private submitQuestion(): void {
    const text = this.input.value.trim();
    if (!text || this.input.disabled) return;
    this.input.value = "";
    this.events.onQuestion(text);
  }

  private setOpen(open: boolean): void {
    this.panel.hidden = !open;
    this.reopen.hidden = open;
  }
}

export class AnswerView {
  readonly element = el("div", "answer");
  private scheduled = false;
  private text = "";

  constructor(private scroller: HTMLElement) {
    this.element.append(el("p", "waiting", "Reading your code. This can take a minute."));
  }

  setText(text: string): void {
    if (text === this.text) return;
    this.text = text;
    if (this.scheduled) return;
    // Pieces can arrive faster than the screen refreshes, so draw once per frame.
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      const { scrollTop, scrollHeight, clientHeight } = this.scroller;
      const atBottom = scrollHeight - scrollTop - clientHeight < 40;
      this.element.replaceChildren(renderMarkdown(this.text));
      // Follow the text only if the reader hasn't scrolled up.
      if (atBottom) this.scroller.scrollTop = this.scroller.scrollHeight;
    });
  }

  remove(): void {
    this.element.remove();
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function makeDraggable(panel: HTMLElement, handle: HTMLElement): void {
  handle.addEventListener("pointerdown", (down) => {
    if ((down.target as Element).closest("button")) return;
    const box = panel.getBoundingClientRect();
    handle.setPointerCapture(down.pointerId);
    const move = (event: PointerEvent) => {
      const left = box.left + event.clientX - down.clientX;
      const top = box.top + event.clientY - down.clientY;
      // Keep the whole panel on screen so its header can always be grabbed again.
      panel.style.left = `${Math.max(0, Math.min(left, innerWidth - box.width))}px`;
      panel.style.top = `${Math.max(0, Math.min(top, innerHeight - box.height))}px`;
      panel.style.right = panel.style.bottom = "auto";
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("lostpointercapture", () => handle.removeEventListener("pointermove", move), {
      once: true,
    });
  });
}
