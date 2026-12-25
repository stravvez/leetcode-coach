export const MODELS = [
  { id: "gemini-helium", label: "Gemini Helium (strongest free model)" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash (faster)" },
] as const;

export interface Settings {
  apiKey: string;
  model: string;
}

export async function loadSettings(): Promise<Settings> {
  const saved = await browser.storage.local.get(["apiKey", "model"]);
  return {
    apiKey: typeof saved.apiKey === "string" ? saved.apiKey : "",
    model: MODELS.some((m) => m.id === saved.model) ? (saved.model as string) : MODELS[0].id,
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ apiKey: settings.apiKey, model: settings.model });
}
