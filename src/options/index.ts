import { loadSettings, MODELS, saveSettings } from "../shared/settings";

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const key = el<HTMLInputElement>("key");
const model = el<HTMLSelectElement>("model");
const access = el("access");

const origins = browser.runtime.getManifest().host_permissions ?? [];

async function refreshAccess() {
  access.hidden = await browser.permissions.contains({ origins });
}

async function init() {
  model.append(...MODELS.map((m) => new Option(m.label, m.id)));
  const settings = await loadSettings();
  key.value = settings.apiKey;
  model.value = settings.model;
  await refreshAccess();
}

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
