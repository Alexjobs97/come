import type { Unit } from "../types";
import { UNITS } from "../types";
import type { IngredientIndex } from "./ingredients";
import { parseUnit } from "./units";

export interface Detected { name: string; qty: number | null; unit: Unit; ref?: string }

const API = "https://generativelanguage.googleapis.com/v1beta";
const MODEL_KEY = "ricettario-gemini-model";

const PROMPTS = {
  scontrino:
    "Questa è la foto di uno scontrino della spesa italiano. Elenca SOLO i prodotti alimentari e per la cucina acquistati (niente sacchetti, sconti, totali, IVA, buste). " +
    "Per ogni prodotto restituisci il nome generico in italiano al singolare, senza marca (es. \"pasta\", \"latte\", \"pomodori pelati\", \"uova\"), la quantità acquistata e l'unità. " +
    "Usa il formato della confezione se leggibile (500 g → 500 \"g\", 1 L → 1 \"l\"); se vedi solo il numero di pezzi usa \"pz\"; se non sai la quantità usa null.",
  frigo:
    "Questa è la foto di un frigorifero, una dispensa o di alimenti sul tavolo. Elenca gli alimenti e gli ingredienti che riconosci con certezza, con nome generico in italiano al singolare (es. \"uova\", \"latte\", \"carote\", \"mozzarella\"). " +
    "Per la quantità: conta i pezzi visibili se sono contabili (\"pz\"), altrimenti usa null. Non inventare ciò che non si vede.",
} as const;

const FORMAT = ' Rispondi SOLO con un array JSON di oggetti {"name": string, "qty": number|null, "unit": "g"|"kg"|"ml"|"l"|"pz"}.';

/** Sceglie da solo un modello "flash" gratuito tra quelli disponibili per la chiave (i nomi cambiano nel tempo). */
async function pickModel(key: string, force = false): Promise<string> {
  if (!force) { try { const m = localStorage.getItem(MODEL_KEY); if (m) return m; } catch { /* ok */ } }
  const res = await fetch(`${API}/models?pageSize=200`, { headers: { "x-goog-api-key": key } });
  if (!res.ok) throw new Error(res.status === 400 || res.status === 403 ? "Chiave Gemini non valida." : `Gemini ha risposto ${res.status}.`);
  const data = (await res.json()) as { models?: Array<{ name: string; supportedGenerationMethods?: string[] }> };
  const ok = (data.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && /gemini-[\d.]+-flash/.test(m.name) && !/image|tts|live|audio|native|embedding|thinking|robotics|computer/.test(m.name))
    .map((m) => m.name.replace(/^models\//, ""));
  const ver = (n: string) => parseFloat(n.match(/gemini-([\d.]+)/)?.[1] ?? "0");
  const score = (n: string) => ver(n) * 100 - (/preview|exp/.test(n) ? 50 : 0) - (/lite/.test(n) ? 20 : 0) - (/-\d{3}$/.test(n) ? 5 : 0);
  ok.sort((a, b) => score(b) - score(a));
  if (!ok.length) throw new Error("Nessun modello Gemini disponibile per questa chiave.");
  try { localStorage.setItem(MODEL_KEY, ok[0]); } catch { /* ok */ }
  return ok[0];
}

export async function geminiDetect(kind: keyof typeof PROMPTS, images: string[], key: string, index: IngredientIndex): Promise<Detected[]> {
  const call = async (model: string) => fetch(`${API}/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: PROMPTS[kind] + FORMAT }, ...images.map((d) => ({ inline_data: { mime_type: "image/jpeg", data: d.split(",")[1] } }))] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
    }),
  });
  let model = await pickModel(key);
  let res = await call(model);
  if (res.status === 404) { model = await pickModel(key, true); res = await call(model); }
  if (res.status === 429) throw new Error("Hai finito le richieste gratuite di Gemini per ora: riprova tra un po'.");
  if (!res.ok) throw new Error(res.status === 400 || res.status === 403 ? "Chiave Gemini non valida o non abilitata." : `Gemini ha risposto ${res.status}.`);
  const body = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const txt = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  let arr: unknown;
  try { arr = JSON.parse(txt.replace(/^```json|```$/g, "").trim()); } catch { throw new Error("Non sono riuscito a leggere la risposta. Riprova con una foto più nitida."); }
  const list = Array.isArray(arr) ? arr : [];
  const out: Detected[] = [];
  for (const x of list as Array<Record<string, unknown>>) {
    const name = String(x.name ?? "").trim().toLowerCase();
    if (!name) continue;
    const u = parseUnit(String(x.unit ?? "pz"));
    let qty = typeof x.qty === "number" && isFinite(x.qty) && x.qty > 0 ? x.qty : null;
    let unit: Unit = u && (UNITS as readonly string[]).includes(u.unit) ? u.unit : "pz";
    if (u && qty !== null) qty *= u.mult;
    const info = index.find(name);
    if (qty === null && info?.stockUnit === "pz") unit = "pz";
    out.push({ name: info?.name.toLowerCase() ?? name, qty, unit, ref: info?.id });
  }
  return out;
}

/** Testo di uno scontrino con OCR nel browser (gratis, senza chiave): più impreciso di Gemini. */
export async function ocrReceipt(image: string, onProgress?: (p: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("ita", 1, { logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") onProgress?.(m.progress); } });
  try {
    const { data } = await worker.recognize(image);
    return data.text;
  } finally { await worker.terminate(); }
}
