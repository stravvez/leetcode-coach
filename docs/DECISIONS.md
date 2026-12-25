# Decisions

## 1. Read LeetCode's requests, not its page
- **Chose:** `webRequest` in the background script. The submit request has the code, and the check request has the submission id.
- **Rejected:** scraping the page. The Monaco editor only keeps visible lines in the DOM, and class names change with redesigns.
- **Trade-off:** these endpoints are undocumented and could change. Only two files know about them.

## 2. Fetch the problem and verdict from the content script
- **Chose:** the content script calls LeetCode, because it runs on the same site and its requests carry the login normally.
- **Rejected:** `filterResponseData`, which reads the page's own responses. It needs broader permissions, and a bug there could break LeetCode itself.
- **Trade-off:** we poll the verdict a second time.

## 3. Only the background script uses the API key
- **Chose:** the content script sends questions over a port, and the background script calls Gemini.
- **Rejected:** calling Gemini from the content script, which shares a process with the web page.
- **Trade-off:** a small message protocol to maintain. The key is still unencrypted in Firefox's profile, which is acceptable for personal use but not for a product. That would need a backend.

## 4. Gemini's free tier behind an `LlmProvider` interface
- **Chose:** Gemini, because it costs nothing. The rest of the code only sees `stream(request)`.
- **Rejected:** Claude (paid) and Ollama (not installed, and small local models tend to be weaker at judging optimality).
- **Trade-off:** daily and per-minute limits, and Google may use the data.

## 5. Plain `fetch` with our own stream parser
- **Chose:** about 35 lines in `sse.ts`.
- **Rejected:** the `@google/genai` SDK, which is a large bundle for one endpoint.
- **Trade-off:** we handle errors ourselves. Example: Google's docs say a bad key gives 401, but the endpoint returned 400 with `API_KEY_INVALID`.

## 6. The conversation lives in the panel
- **Chose:** every question sends the full context, so the background script remembers nothing about the chat.
- **Rejected:** keeping chats in the background script. Firefox stops idle Manifest V3 background scripts, which would lose them.
- **Trade-off:** each follow-up resends the problem and code, which uses more of the free quota.

## 7. "Show solution" is a second request
- **Chose:** the solution is only generated when asked for.
- **Rejected:** generating it with the review and hiding it. That costs tokens every time and risks the answer leaking into the hints.
- **Trade-off:** you wait again, and it counts as another request.

## 8. A small Markdown renderer that never uses `innerHTML`
- **Chose:** build elements and text nodes directly, so HTML in an answer is shown as text.
- **Rejected:** `marked` plus `DOMPurify`: more capable, but two dependencies for five formatting features.
- **Trade-off:** no tables, links or nested lists.

## 9. Mistakes come from a fixed list and count per problem
- **Chose:** the model picks one of 13 tags. A pattern needs two different problems.
- **Rejected:** free-text labels, which can't be counted because the wording varies.
- **Trade-off:** some mistakes only fit "other", which is never reported as a pattern.
