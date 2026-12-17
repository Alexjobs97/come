/** Utilità di testo: normalizzazione senza accenti, tokenizzazione, "stem" italiano leggero. */

export const norm = (s: string): string =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’`´]/g, "'").trim();

const STOP = new Set([
  "di", "d", "del", "della", "dello", "dei", "delle", "degli", "al", "alla", "allo", "ai", "alle",
  "il", "lo", "la", "le", "i", "gli", "un", "una", "uno", "in", "a", "da", "per", "con", "su",
]);

/** Parole normalizzate (solo lettere/numeri), senza articoli e preposizioni. */
export function words(s: string, keepStop = false): string[] {
  return norm(s)
    .replace(/'/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((w) => w && (keepStop || !STOP.has(w)));
}

/** Toglie la vocale finale (patate/patata/patati → patat) per confrontare singolare e plurale. */
export function stem(w: string): string {
  if (w.length <= 3) return w;
  return w.replace(/[aeio]$/, "");
}

/** Due parole "uguali" per ricerca: uguali, stesso stem, oppure la digitata è prefisso (≥4 lettere). */
export function wordMatches(typed: string, candidate: string): boolean {
  if (typed === candidate) return true;
  if (stem(typed) === stem(candidate)) return true;
  if (typed.length >= 4 && candidate.startsWith(typed)) return true;
  return false;
}

export const uid = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);

export const capitalize = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);
