# Learn: how the core works (and how to rewrite it yourself)

## The whole flow
1. You press Submit. LeetCode sends `POST /problems/two-sum/submit/` with your code.
2. `background/index.ts` sees it and gives it to the `SubmissionDetector`.
3. LeetCode polls `GET /submissions/detail/123/check/`. The detector now has code and id, and tells the tab.
4. `content/leetcode.ts` fetches the problem and waits for the verdict.
5. `content/ask.ts` sends it all to the background script, which streams Gemini's answer back.
6. `content/panel.ts` draws the answer as it arrives.

---

## 1. Matching submissions (`background/detector.ts`)
**Problem:** one request has the code, another has the id, and nothing in them links the two.

**Key idea:** it's a join. The shared key is the browser tab.

**Recipe:**
1. Keep a `Map` from tab id to the pending submit.
2. On submit, store the slug, language and code.
3. On check, look up the tab. If something is pending, combine them and delete the pending entry, so later polls return null.
4. Handle the race: a late poll for submission 100 can arrive after you submit again. Ids only go up, so remember the last one per tab and ignore anything not larger.
5. If the submit itself fails, delete the pending entry.

**Try it:** delete the `lastId` check and run `npm test`. Which test fails, and what would you have seen on screen?

## 2. Reading a stream (`background/sse.ts`)
**Problem:** the answer arrives as events separated by blank lines, but the network cuts the bytes anywhere, even inside one character.

**Key idea:** buffer. Only process what is certainly complete.

**Recipe:**
1. Decode with `{ stream: true }`, so `TextDecoder` holds back half a character until the rest arrives.
2. Add the text to a buffer and split it on blank lines.
3. The last piece may be incomplete, so put it back in the buffer (`events.pop()`).
4. From each complete event, take the lines starting with `data:`.
5. When the stream ends, process what is left.

**Try it:** the test feeds one byte at a time. Remove `{ stream: true }` and see what happens to `é`.

## 3. Cancelling old work (`content/index.ts`)
**Problem:** you submit again while the first review is still being written. The old text must not land in the new panel.

**Key idea:** every submission owns an `AbortController`. Starting a new one aborts the old one.

**Recipe:**
1. On a new submission, abort the current controller and create another.
2. Pass its `signal` to every `fetch` and to `ask()`.
3. After each `await`, check whether the signal was aborted, because the world may have changed while you waited.
4. In `ask()`, aborting disconnects the port. The background script sees that and aborts its Gemini request too.

## 4. Finding patterns (`shared/history.ts`)
**Key idea:** group by, then count distinct.

**Recipe:**
1. Make a `Map` from mistake to a `Set` of problem titles.
2. Add each entry's title. The `Set` ignores repeats.
3. Keep mistakes with at least two problems and sort by size.

This is the same "hash map of sets" idea as LeetCode 49, Group Anagrams.

## Interview questions to practise
- Why does the API key stay in the background script?
- What happens if Firefox stops the background script between two questions? And during one?
- Why is `innerHTML` dangerous here, when the text comes from a model rather than a user?
- How would this change if 10,000 people used it?
