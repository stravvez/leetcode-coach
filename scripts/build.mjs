// Bundles the extension into dist/. With --e2e it builds a copy that talks to a
// local mock server instead of LeetCode and Gemini, so the real build never
// contains localhost access.
import { build } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const e2e = process.argv.includes("--e2e");
const out = e2e ? "dist-e2e" : "dist";
const mock = "http://localhost:8787";

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

await build({
  entryPoints: {
    background: "src/background/index.ts",
    content: "src/content/index.ts",
    options: "src/options/index.ts",
  },
  bundle: true,
  format: "iife",
  target: "firefox142",
  outdir: out,
  loader: { ".css": "text" },
  define: {
    __LEETCODE_ORIGIN__: JSON.stringify(e2e ? mock : "https://leetcode.com"),
    __GEMINI_ORIGIN__: JSON.stringify(e2e ? mock : "https://generativelanguage.googleapis.com"),
  },
});

await cp("src/options/options.html", `${out}/options.html`);
await cp("src/icon.svg", `${out}/icon.svg`);

const manifest = JSON.parse(await readFile("src/manifest.json", "utf8"));
if (e2e) {
  // Match patterns can't contain a port; without one they match every port.
  manifest.host_permissions = ["http://localhost/*"];
  manifest.content_scripts[0].matches = ["http://localhost/*"];
}
await writeFile(`${out}/manifest.json`, JSON.stringify(manifest, null, 2));
console.log(`Built ${out}/`);
