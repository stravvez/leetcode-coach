// Runs the real extension in headless Firefox against a mock LeetCode and Gemini.
// Usage: npm run e2e
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Builder, By, Key, until } from "selenium-webdriver";
import firefox from "selenium-webdriver/firefox.js";

const PORT = 8787;
const ORIGIN = `http://localhost:${PORT}`;
const KEY = "test-key";

// ---- Mock server ----
let nextId = 100;
let geminiMode = "ok";
const polls = new Map();
const accepted = new Map();
const geminiRequests = [];

const page = `<!doctype html><html class="dark"><title>mock</title><h1>Mock problem</h1>
<script>
  window.shortcuts = 0;
  document.addEventListener("keydown", () => window.shortcuts++);
  async function poll(id) {
    for (;;) {
      const r = await (await fetch("/submissions/detail/" + id + "/check/")).json();
      if (r.state === "SUCCESS") return;
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  async function submitCode(code, path = "/problems/two-sum/submit/") {
    const r = await fetch(path, { method: "POST", body: JSON.stringify({ lang: "cpp", question_id: "1", typed_code: code }) });
    if (r.ok) await poll((await r.json()).submission_id);
  }
</script></html>`;

const server = createServer(async (req, res) => {
  const url = new URL(req.url, ORIGIN);
  let body = "";
  for await (const part of req) body += part;
  const json = (value, status = 200) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(value));
  };

  if (url.pathname.endsWith("/submit/")) {
    const id = nextId++;
    accepted.set(String(id), JSON.parse(body).typed_code.includes("GOOD"));
    return json({ submission_id: id });
  }
  const check = url.pathname.match(/^\/submissions\/detail\/(\d+)\/check\/$/)?.[1];
  if (check) {
    polls.set(check, (polls.get(check) ?? 0) + 1);
    if (polls.get(check) < 3) return json({ state: "PENDING" });
    return json(
      accepted.get(check)
        ? { state: "SUCCESS", status_code: 10, status_msg: "Accepted", total_correct: 63, total_testcases: 63, status_runtime: "3 ms", status_memory: "10 MB" }
        : { state: "SUCCESS", status_code: 11, status_msg: "Wrong Answer", total_correct: 3, total_testcases: 63, input_formatted: "[3,3], 6", code_output: "[0,0]", expected_output: "[0,1]" },
    );
  }
  if (url.pathname === "/graphql/") {
    return json({ data: { question: { title: JSON.parse(body).variables.titleSlug === "two-sum" ? "Two Sum" : "Three Sum", difficulty: "Easy", content: "<p>n &lt;= 10<sup>4</sup></p>" } } });
  }
  if (url.pathname.includes(":streamGenerateContent")) {
    const request = JSON.parse(body);
    geminiRequests.push({ key: req.headers["x-goog-api-key"], url: req.url, ...request });
    if (geminiMode === "quota") {
      return json({ error: { code: 429, message: "quota", details: [{ retryDelay: "34s" }] } }, 429);
    }
    res.writeHead(200, { "content-type": "text/event-stream" });
    const last = request.contents.at(-1).parts[0].text;
    const isAccepted = request.systemInstruction.parts[0].text.includes("### Complexity");
    const reply = request.contents.length === 1 && isAccepted
      ? "OPTIMAL: no\n\n### Verdict\nA hash map is faster.\n"
      : request.contents.length === 1
      ? "MISTAKE: off-by-one\n\n### What went wrong\nYou reuse index `i`.\n\n### Hints\n1. Look at **the inner loop**.\n2. Where does `j` start?\n"
      : `Answer to: ${last}\n\n\`\`\`cpp\nfor (int j = i + 1; j < n; ++j) {}\n\`\`\`\n`;
    for (let i = 0; i < reply.length; i += 9) {
      res.write(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: reply.slice(i, i + 9) }] } }] })}\r\n\r\n`);
      await new Promise((r) => setTimeout(r, 10));
    }
    return res.end(`data: ${JSON.stringify({ candidates: [{ finishReason: "STOP" }] })}\r\n\r\n`);
  }
  res.writeHead(200, { "content-type": "text/html" });
  res.end(page);
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

// ---- Browser ----
const options = new firefox.Options()
  .addArguments("-headless")
  .windowSize({ width: 1280, height: 860 })
  .setPreference("network.dns.localDomains", "localhost");
// Automation can't touch extension pages without this. It applies to this temporary profile only.
const service = new firefox.ServiceBuilder().addArguments("--allow-system-access");
const driver = await new Builder()
  .forBrowser("firefox")
  .setFirefoxOptions(options)
  .setFirefoxService(service)
  .build();

/** Text of the panel, or "" when it isn't on the page. */
const panelText = () =>
  driver.executeScript(() => {
    for (const el of document.body.children) {
      const panel = el.shadowRoot?.querySelector(".panel");
      if (panel && !panel.hidden) return panel.innerText;
    }
    return "";
  });
const waitFor = async (text) => {
  await driver.wait(async () => (await panelText()).includes(text), 8000).catch(async () => {
    throw new Error(`Panel never showed "${text}". It shows:\n${await panelText()}`);
  });
};
const inPanel = async (css) => {
  const host = await driver.executeScript(() => [...document.body.children].find((el) => el.shadowRoot));
  return (await host.getShadowRoot()).findElement(By.css(css));
};
const submit = (code, path) => driver.executeScript("submitCode(arguments[0], arguments[1] ?? undefined)", code, path);
const enabled = async () => driver.wait(until.elementIsEnabled(await inPanel("textarea")), 8000);
const screenshot = async (name) => {
  await mkdir("web-ext-artifacts", { recursive: true });
  await writeFile(`web-ext-artifacts/${name}.png`, await driver.takeScreenshot(), "base64");
};
const step = (name) => console.log(`ok  ${name}`);

try {
  await driver.installAddon(resolve("dist-e2e"), true);

  await driver.get(`${ORIGIN}/problems/two-sum/`);
  await submit("BAD");
  await waitFor("Add your free Gemini API key");
  step("asks for a key when there is none");

  const page1 = await driver.getWindowHandle();
  await (await inPanel(".error button:last-child")).click();
  await driver.wait(async () => (await driver.getAllWindowHandles()).length === 2, 5000);
  const settingsTab = (await driver.getAllWindowHandles()).find((handle) => handle !== page1);
  await driver.switchTo().window(settingsTab);
  await driver.wait(until.elementLocated(By.css("option")), 5000);
  await driver.findElement(By.id("key")).sendKeys(KEY);
  await driver.findElement(By.css("button[type=submit]")).click();
  await driver.wait(until.elementTextIs(driver.findElement(By.id("status")), "Saved."), 5000);
  await driver.close();
  await driver.switchTo().window(page1);
  step("opens settings from the panel and saves them");

  await driver.get(`${ORIGIN}/problems/two-sum/`);
  await submit("BAD code");
  await waitFor("Where does j start?");
  await waitFor("Wrong Answer, 3 of 63 tests");
  await enabled();
  const first = geminiRequests.at(-1);
  assert.equal(first.key, KEY);
  assert.ok(!first.url.includes(KEY), "key must not be in the URL");
  const sent = first.contents[0].parts[0].text;
  for (const part of ["BAD code", "10^4", "[3,3], 6", "[0,1]"]) assert.ok(sent.includes(part), part);
  assert.ok(!(await panelText()).includes("MISTAKE"));
  await screenshot("review");
  step("reviews a wrong answer with full context");

  await (await inPanel("textarea")).sendKeys("why?", Key.ENTER);
  await waitFor("Answer to: why?");
  await enabled();
  assert.deepEqual(geminiRequests.at(-1).contents.map((c) => c.role), ["user", "model", "user"]);
  assert.equal(await driver.executeScript("return window.shortcuts"), 0);
  step("answers a follow-up without triggering page shortcuts");

  geminiMode = "quota";
  await (await inPanel(".solution")).click();
  await waitFor("retrying in 34s");
  assert.ok(await (await inPanel(".solution")).isDisplayed());
  geminiMode = "ok";
  await (await inPanel(".error button")).click();
  await waitFor("Answer to: Show me the full solution");
  await enabled();
  await driver.wait(async () => !(await (await inPanel(".solution")).isDisplayed()), 3000);
  assert.deepEqual(geminiRequests.at(-1).contents.map((c) => c.role), ["user", "model", "user", "model", "user"]);
  await screenshot("solution");
  step("recovers from a used-up quota and shows the solution");

  await submit("GOOD code");
  await waitFor("Accepted, but there is a better approach");
  await waitFor("Show optimal solution");
  assert.ok(!(await panelText()).includes("why?"));
  assert.ok(geminiRequests.at(-1).systemInstruction.parts[0].text.includes("### Complexity"));
  step("starts fresh for an accepted submission");

  await submit("BAD", "/problems/three-sum/submit/");
  await waitFor("Three Sum");
  await waitFor("Where does j start?");
  await enabled();
  assert.ok(!geminiRequests.at(-1).contents[0].parts[0].text.includes("<past_mistakes>"));
  await submit("BAD again");
  await waitFor("Two Sum");
  await waitFor("Where does j start?");
  await enabled();
  assert.ok(geminiRequests.at(-1).contents[0].parts[0].text.includes("off-by-one: Two Sum, Three Sum"));
  step("remembers a mistake made on two problems");

  const before = geminiRequests.length;
  await driver.get(`${ORIGIN}/contest/weekly-contest-1/problems/two-sum/`);
  await submit("BAD", "/contest/api/weekly-contest-1/problems/two-sum/submit/");
  await submit("BAD");
  await driver.sleep(1500);
  assert.equal(geminiRequests.length, before);
  assert.equal(await panelText(), "");
  step("stays off during contests");

  console.log("All e2e checks passed.");
} finally {
  await driver.quit();
  server.close();
  server.closeAllConnections();
}
