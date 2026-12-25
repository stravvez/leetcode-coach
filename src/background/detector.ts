import type { DetectedSubmission } from "../shared/types";

interface PendingSubmit extends Omit<DetectedSubmission, "submissionId"> {
  requestId: string;
}

/**
 * Joins two separate LeetCode requests into one submission:
 *   POST /problems/<slug>/submit/            has the code, but no id yet
 *   GET  /submissions/detail/<id>/check/     has the id, but no code
 * They share only the browser tab, so that is the join key.
 */
export class SubmissionDetector {
  private pending = new Map<number, PendingSubmit>();
  private lastId = new Map<number, number>();

  onSubmit(tabId: number, requestId: string, url: string, body: string): void {
    const slug = submitSlug(url);
    const parsed = parseSubmitBody(body);
    if (slug && parsed) this.pending.set(tabId, { requestId, slug, ...parsed });
  }

  /** The submit was rejected (rate limit, logged out), so no check will follow. */
  onSubmitFailed(tabId: number, requestId: string): void {
    if (this.pending.get(tabId)?.requestId === requestId) this.pending.delete(tabId);
  }

  /** Returns the submission on its first check, and null for every later poll. */
  onCheck(tabId: number, url: string): DetectedSubmission | null {
    const submissionId = checkId(url);
    const pending = this.pending.get(tabId);
    if (!submissionId || !pending) return null;

    // LeetCode ids only go up, so a smaller one is a late poll of an older submission.
    if (Number(submissionId) <= (this.lastId.get(tabId) ?? 0)) return null;

    this.pending.delete(tabId);
    this.lastId.set(tabId, Number(submissionId));
    const { slug, lang, code } = pending;
    return { submissionId, slug, lang, code };
  }

  forgetTab(tabId: number): void {
    this.pending.delete(tabId);
    this.lastId.delete(tabId);
  }
}

export function submitSlug(url: string): string | null {
  // Anchored at the start, so /contest/api/<contest>/problems/<slug>/submit/ never matches.
  return new URL(url).pathname.match(/^\/problems\/([a-z0-9-]+)\/submit\/?$/)?.[1] ?? null;
}

export function checkId(url: string): string | null {
  // "Run" uses ids like runcode_1700000000.12_abc, which \d+ rejects.
  return new URL(url).pathname.match(/^\/submissions\/detail\/(\d+)\/check\/?$/)?.[1] ?? null;
}

function parseSubmitBody(body: string): { lang: string; code: string } | null {
  try {
    const data = JSON.parse(body) as { lang?: unknown; typed_code?: unknown };
    if (typeof data.lang !== "string" || typeof data.typed_code !== "string") return null;
    return { lang: data.lang, code: data.typed_code };
  } catch {
    return null;
  }
}
