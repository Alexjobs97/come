import { FETCH_RECIPE_FUNCTION } from "../config";
import { currentSession, supa } from "./supabase";

export const normalizeUrl = (raw: string): string | null => {
  const t = raw.trim();
  if (!t) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : "https://" + t);
    return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.toString() : null;
  } catch { return null; }
};

async function withTimeout<T>(p: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await p(c.signal); } finally { clearTimeout(t); }
}

/** Proxy pubblici (gratis) usati solo se la funzione Supabase non è disponibile. */
const PROXIES: Array<(u: string) => string> = [
  (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
  (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
];

/**
 * Scarica l'HTML di una pagina. Ordine:
 *  1) funzione Edge "fetch-recipe" del tuo Supabase (privata, solo utenti loggati)
 *  2) proxy CORS pubblici
 * Se nessuno funziona, l'editor invita a incollare il testo.
 */
export async function fetchPageHtml(rawUrl: string): Promise<{ html: string; url: string }> {
  const url = normalizeUrl(rawUrl);
  if (!url) throw new Error("Il link non sembra valido.");

  const c = supa();
  if (c && (await currentSession())) {
    try {
      const { data, error } = await c.functions.invoke(FETCH_RECIPE_FUNCTION, { body: { url } });
      if (!error && data && typeof data.html === "string") return { html: data.html, url: data.url ?? url };
    } catch { /* funzione non installata: passo ai proxy */ }
  }

  for (const make of PROXIES) {
    try {
      const html = await withTimeout(async (signal) => {
        const res = await fetch(make(url), { signal });
        if (!res.ok) throw new Error(String(res.status));
        return res.text();
      }, 12000);
      if (html.length > 500) return { html, url };
    } catch { /* provo il prossimo */ }
  }
  throw new Error("Non riesco a scaricare la pagina. Apri il sito, copia il testo della ricetta e incollalo qui.");
}
