import { clearHistory, findPatterns, loadHistory } from "../shared/history";
import { loadSettings, MODELS, saveSettings } from "../shared/settings";

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const key = el<HTMLInputElement>("key");
const model = el<HTMLSelectElement>("model");
const access = el("access");

const origins = browser.runtime.getManifest().host_permissions ?? [];

async function refreshAccess() {
  access.hidden = await browser.permissions.contains({ origins });
}

async function showHistory() {
  const history = await loadHistory();
  const patterns = findPatterns(history);
  el("patterns").replaceChildren(
    ...patterns.map(({ mistake, problems }) => {
      const li = document.createElement("li");
      li.textContent = `${mistake.replaceAll("-", " ")}: ${problems.join(", ")}`;
      return li;
    }),
  );
  el("empty").hidden = patterns.length > 0;
  el("count").textContent = `${history.length} reviews saved.`;
  el<HTMLButtonElement>("clear").disabled = history.length === 0;
}

async function init() {
  model.append(...MODELS.map((m) => new Option(m.label, m.id)));
  const settings = await loadSettings();
  key.value = settings.apiKey;
  model.value = settings.model;
  await refreshAccess();
  await showHistory();
}

el("clear").addEventListener("click", async () => {
  if (!confirm("Delete all saved reviews? This can't be undone.")) return;
  await clearHistory();
  await showHistory();
});

el("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  await saveSettings({ apiKey: key.value.trim(), model: model.value });
  el("status").textContent = "Saved.";
});

// Firefox only allows a permission prompt directly inside a click handler.
el("grant").addEventListener("click", async () => {
  await browser.permissions.request({ origins });
  await refreshAccess();
});

void init();
