# LeetCode Coach

A Firefox extension that reviews every LeetCode submission. Failed ones get a trace and hints, accepted ones get a verdict on whether the approach is optimal, and you can ask follow-up questions in the same panel.

## Set up
1. `npm install`, then `npm run build`.
2. In Firefox, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `dist/manifest.json`.
3. Create a free key at [Google AI Studio](https://aistudio.google.com/apikey).
4. Click the extension's toolbar icon, paste the key and save.
5. Reload any LeetCode tab that was already open, then submit something.

### Keep it installed
Firefox removes temporary add-ons, along with their saved key and history, when it closes. For a permanent install, Mozilla has to sign the extension. Signing is free, and "unlisted" means it isn't shown in the store.

1. Create API credentials at <https://addons.mozilla.org/developers/addon/api/key/>.
2. Run `npm run build`, then `npx web-ext sign --source-dir dist --channel unlisted --api-key <issuer> --api-secret <secret>`. This uploads the extension to Mozilla.
3. Open the `.xpi` file from `web-ext-artifacts/` in Firefox.

Each later signing needs a higher `version` in `src/manifest.json`.

## Commands
| Command | What it does |
|---|---|
| `npm run build` | Bundles into `dist/` |
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | Mozilla's extension linter (build first) |
| `npm run e2e` | Real headless Firefox against a mock LeetCode and Gemini |

## What leaves your browser
Each review sends Google the problem text, your code, LeetCode's result and your chat messages. Failed submissions also include your repeated mistakes and the problems they happened on. On the free tier, Google may use this to improve its products.

## Limits
- LeetCode's internal requests are undocumented. If reviews stop appearing, start with `src/background/detector.ts` and `src/content/leetcode.ts`.
- The optimality verdict is the model's judgement and can be wrong.
- It is off on contest pages.
