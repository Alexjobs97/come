import type { Difficulty, Ingredient, Recipe, Step, Unit } from "../types";
import { IngredientIndex, defaultIndex } from "./ingredients";
import { uid } from "./text";
import { parseUnit } from "./units";

// ───────────────────────── numeri e frazioni ─────────────────────────

const UNICODE_FRAC: Record<string, string> = {
  "½": " 1/2", "⅓": " 1/3", "⅔": " 2/3", "¼": " 1/4", "¾": " 3/4", "⅛": " 1/8", "⅜": " 3/8", "⅝": " 5/8", "⅞": " 7/8",
  "⅕": " 1/5", "⅖": " 2/5", "⅗": " 3/5", "⅘": " 4/5", "⅙": " 1/6", "⅚": " 5/6",
};
const replaceFractions = (s: string) => s.replace(/[½⅓⅔¼¾⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]/g, (m) => UNICODE_FRAC[m]).replace(/(\d)\s+(\d)\/(\d)/g, "$1 $2/$3");

const WORD_NUM: Record<string, number> = {
  un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10,
  mezzo: 0.5, mezza: 0.5, "mezz": 0.5,
};

/** "1", "1,5", "1/2", "1 1/2" → numero. */
function parseNumberToken(s: string): number | null {
  const t = s.trim().replace(",", ".");
  let m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return +m[1] + +m[2] / +m[3];
  m = t.match(/^(\d+)\/(\d+)$/);
  if (m) return +m[1] / +m[2];
  if (/^\d+(\.\d+)?$/.test(t)) return parseFloat(t);
  return null;
}

const NUM_RE = "(\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?)";
const START_QTY = new RegExp(`^${NUM_RE}(?:\\s*(?:-|–|—|a|o|oppure|to)\\s*${NUM_RE})?`, "i");

// ───────────────────────── riga di ingrediente ─────────────────────────

const QB_RE = /\b(q\.?\s?b\.?|quanto basta|a piacere|to taste|as needed|secondo gusto)\b/i;
const OPTIONAL_RE = /\b(facoltativ[oaie]|opzional[ei]|optional|se piace|a piacere)\b/i;

export interface ParsedLine { ingredient: Ingredient; ok: boolean; }

export function parseIngredientLine(rawLine: string, index: IngredientIndex = defaultIndex): Ingredient | null {
  let line = rawLine.replace(/^[\s\-•*▢☐□✓✔·–—►▪●]+/, "").trim();
  if (!line) return null;
  line = replaceFractions(line).replace(/\s+/g, " ");

  // note tra parentesi
  const notes: string[] = [];
  line = line.replace(/\(([^)]*)\)/g, (_m, inner: string) => { if (inner.trim()) notes.push(inner.trim()); return " "; }).replace(/\s+/g, " ").trim();
  line = line.replace(/^(circa|ca\.?|about|approx\.?)\s+/i, ""); // solo davanti alla quantità: nelle note "circa" resta

  let optional = false;
  if (OPTIONAL_RE.test(line) && !QB_RE.test(line.replace(OPTIONAL_RE, ""))) {
    // "a piacere" da solo vale come q.b.: lo trattiamo sotto
  }
  if (/\b(facoltativ[oaie]|opzional[ei]|optional)\b/i.test(line)) {
    optional = true;
    line = line.replace(/\b(facoltativ[oaie]|opzional[ei]|optional)\b/gi, "").trim();
  }

  let qty: number | null = null;
  let unit: Unit = "pz";
  let mult = 1;
  let fromCup = false;
  let hasQty = false;
  let rest = line;

  // 1) numero all'inizio ("250 g farina", "250g farina", "1 1/2 cup flour", "2-3 spicchi")
  const m = rest.match(START_QTY);
  if (m) {
    const a = parseNumberToken(m[1]);
    const b = m[2] ? parseNumberToken(m[2]) : null;
    if (a !== null) {
      qty = b !== null && b > a ? (a + b) / 2 : a;
      hasQty = true;
      rest = rest.slice(m[0].length).trim();
      // unità attaccata al numero ("250g")
      const att = rest.match(/^([a-zA-Zà-ú]+\.?)(\s|$)/);
      if (att) {
        const def = parseUnit(att[1]);
        if (def) { unit = def.unit; mult = def.mult; fromCup = /^cups?$/i.test(att[1]); rest = rest.slice(att[0].length).trim(); }
        else if (/^c\.?$/i.test(att[1])) { unit = "cucchiaio"; rest = rest.slice(att[0].length).trim(); }
      }
    }
  } else {
    // 2) parole: "un pizzico di sale", "mezzo limone", "due uova", "una noce di burro"
    const w = rest.match(/^(un'?|uno|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|mezzo|mezza|mezz')\s*/i);
    if (w && !/^un\s+po'?\b/i.test(rest)) {
      const key = w[1].toLowerCase().replace("'", "");
      if (key in WORD_NUM) {
        qty = WORD_NUM[key];
        hasQty = true;
        rest = rest.slice(w[0].length).trim();
      }
    }
  }

  // unità dopo il numero (se non già presa)
  if (hasQty && unit === "pz" && mult === 1) {
    const um = rest.match(/^([a-zA-Zà-ú]+\.?)(?=\s|$)/);
    if (um) {
      const def = parseUnit(um[1]);
      if (def) { unit = def.unit; mult = def.mult; fromCup = /^cups?$/i.test(um[1]); rest = rest.slice(um[0].length).trim(); }
      else if (/^c\.$/i.test(um[1])) { unit = "cucchiaio"; rest = rest.slice(um[0].length).trim(); }
      else if (/^fl\.?$/i.test(um[1])) {
        const next = rest.slice(um[0].length).trim().match(/^oz\.?/i);
        if (next) { unit = "ml"; mult = 29.6; rest = rest.slice(um[0].length).trim().slice(next[0].length).trim(); }
      } else if (/^(noce|noci)$/i.test(um[1]) && /^(noce|noci)\s+di\s+burro/i.test(rest)) {
        unit = "g"; mult = 20; rest = rest.slice(um[0].length).trim();
      }
    }
  }

  // quanto basta
  let qb = false;
  if (QB_RE.test(rest) || (!hasQty && QB_RE.test(line))) {
    qb = true;
    rest = rest.replace(QB_RE, " ").replace(/\s+/g, " ").trim();
  }
  if (/^un\s+po'?\s+di\b/i.test(rest)) { qb = true; rest = rest.replace(/^un\s+po'?\s+di\s+/i, ""); }

  // 3) quantità in coda ("farina 00 250 g", "sale 5g")
  if (!hasQty && !qb) {
    const tail = rest.match(new RegExp(`^(.+?)[,\\s]+${NUM_RE}\\s*([a-zA-Z]+)$`));
    if (tail) {
      const def = parseUnit(tail[3]);
      const n = parseNumberToken(tail[2]);
      if (def && n !== null) { qty = n; unit = def.unit; mult = def.mult; hasQty = true; rest = tail[1]; }
    }
  }

  // nome e note
  rest = rest.replace(/^(di|d'|del|della|dello)\s*/i, "").replace(/^d'/i, "");
  let name = rest;
  const comma = rest.indexOf(",");
  if (comma > 0) { const n = rest.slice(comma + 1).replace(/^[\s,.;]+|[\s,.;]+$/g, ""); if (n) notes.push(n); name = rest.slice(0, comma); }
  name = name.replace(/[.;:]+$/, "").replace(/\s+/g, " ").trim();
  if (!name) return null;
  if (/^(ingredienti|ingredients)$/i.test(name)) return null;

  const info = index.find(name);

  if (hasQty && qty !== null) {
    qty = qty * mult;
    // 1 cup di farina → grammi (se il dizionario conosce la densità di un solido)
    if (fromCup && unit === "ml" && info?.density && info.stockUnit === "g") { qty = Math.round((qty * info.density) / 5) * 5; unit = "g"; }
    else if (unit === "g" || unit === "ml") qty = Math.round(qty * 10) / 10;
    if (unit === "g" && qty >= 1000 && qty % 100 === 0) { /* lasciamo in g: lo semplifica la visualizzazione */ }
  } else {
    qty = null;
  }

  // se manca del tutto la quantità, è q.b.
  if (!hasQty) qb = true;
  const ing: Ingredient = {
    id: uid(), name, qty: qb ? null : qty, unit: qb ? "pz" : unit,
    ...(notes.length ? { note: notes.join(", ") } : {}),
    ...(optional ? { optional: true } : {}),
    ...(info ? { ref: info.id } : {}),
  };
  return ing;
}

/** Testo multi-riga → ingredienti (riconosce le righe di gruppo "Per la crema:"). */
export function parseIngredientBlock(text: string, index: IngredientIndex = defaultIndex): Ingredient[] {
  const out: Ingredient[] = [];
  let group: string | undefined;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const g = groupHeader(line);
    if (g !== null) { group = g; continue; }
    const ing = parseIngredientLine(line, index);
    if (ing) out.push(group ? { ...ing, group } : ing);
  }
  return out;
}

function groupHeader(line: string): string | null {
  const l = line.replace(/^[#*\-\s_]+|[#*\s_]+$/g, "");
  if (/^\d/.test(l) || /^[½¼¾⅓⅔]/.test(l)) return null;
  const m = l.match(/^(per\s+(?:il|la|lo|l'|i|le|gli)?\s*[^:]{2,40}|[^:]{2,40}):?$/i);
  if (m && (/:$/.test(l) || /^per\s/i.test(l))) {
    const t = l.replace(/:$/, "").trim();
    if (t.split(" ").length <= 6 && !QB_RE.test(t)) return t.charAt(0).toUpperCase() + t.slice(1);
  }
  return null;
}

// ───────────────────────── durate ─────────────────────────

/** "1 ora e 30 minuti", "1h30", "45'", "PT1H30M", "mezz'ora" → minuti. */
export function parseDuration(input: string | undefined | null): number | undefined {
  if (!input) return undefined;
  const s = String(input).toLowerCase().trim();
  const iso = s.match(/^p(?:(\d+)d)?t?(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?(?:(\d+)s)?$/i);
  if (iso && (iso[1] || iso[2] || iso[3] || iso[4])) {
    return Math.round((+(iso[1] ?? 0)) * 1440 + (+(iso[2] ?? 0)) * 60 + +(iso[3] ?? 0) + (+(iso[4] ?? 0)) / 60);
  }
  let min = 0;
  let found = false;
  if (/mezz'?\s?ora/.test(s)) { min += 30; found = true; }
  if (/un quarto d'?ora/.test(s)) { min += 15; found = true; }
  const h = s.match(/(\d+(?:[.,]\d+)?)\s*(?:h|ore|ora)\b\s*(?:e\s*(mezza|mezzo))?(?:\s*(?:e\s*)?(\d+)\b(?!\s*(?:h|ore|ora)))?/);
  if (h) {
    min += parseFloat(h[1].replace(",", ".")) * 60;
    if (h[2]) min += 30;
    if (h[3] && !/min|'/.test(s.slice((h.index ?? 0) + h[0].length - h[3].length))) min += +h[3];
    found = true;
  } else if (/\b(un'?ora|un ora)\b/.test(s)) { min += 60; found = true; }
  const mm = s.match(/(\d+(?:[.,]\d+)?)\s*(?:minuti|minuto|mins|min|m\b|')/);
  if (mm) { min += parseFloat(mm[1].replace(",", ".")); found = true; }
  if (!found) {
    const plain = s.match(/^\d+$/);
    if (plain) return +plain[0];
    return undefined;
  }
  return Math.round(min);
}

/** Rileva i timer nel testo di un passaggio: "cuocere per 10-12 minuti", "1 ora e mezza". */
export interface DetectedTimer { minutes: number; label: string; }
export function detectTimers(text: string): DetectedTimer[] {
  const out: DetectedTimer[] = [];
  const re = /(?:(\d+(?:[.,]\d+)?)\s*(?:-|–|—|a|o)\s*)?(\d+(?:[.,]\d+)?)\s*(minuti|minuto|min|ore|ora|h|secondi|secondo|sec)\b(?:\s*e\s*(mezza|mezzo))?|mezz'?\s?ora|un quarto d'?ora|un'?ora/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const full = m[0].toLowerCase();
    let minutes: number;
    if (/mezz/.test(full) && !m[2]) minutes = 30;
    else if (/quarto/.test(full)) minutes = 15;
    else if (/^un'?ora$/.test(full)) minutes = 60;
    else {
      const lower = m[1] ? parseFloat(m[1].replace(",", ".")) : parseFloat(m[2].replace(",", "."));
      const unit = m[3].toLowerCase();
      if (/^(sec|secondi|secondo)$/.test(unit)) minutes = lower / 60;
      else if (/^(ore|ora|h)$/.test(unit)) minutes = lower * 60 + (m[4] ? 30 : 0);
      else minutes = lower;
    }
    if (minutes > 0 && minutes <= 24 * 60) out.push({ minutes: Math.round(minutes * 100) / 100, label: m[0].trim() });
  }
  return out;
}

// ───────────────────────── testo libero → ricetta ─────────────────────────

const H_ING = /^(?:[#*\s_]*)(ingredienti|ingredients|occorrente|ti serve|per la ricetta)\b[^\n]*$/i;
const H_STEP = /^(?:[#*\s_]*)(preparazione|procedimento|istruzioni|metodo|come si prepara|come si fa|directions|instructions|method|steps|svolgimento)\b[^\n]*$/i;
const H_NOTE = /^(?:[#*\s_]*)(note|consigli|suggerimenti|conservazione|varianti|tips|il consiglio)\b[^\n]*$/i;

export interface DraftRecipe {
  title: string;
  servings?: number;
  servingsLabel?: string;
  prepMin?: number;
  cookMin?: number;
  totalMin?: number;
  ingredients: Ingredient[];
  steps: Step[];
  notes: string[];
  description?: string;
}

export function parseServings(text: string): { n: number; label?: string } | undefined {
  const m =
    text.match(/(?:dosi|porzioni|persone|serves|servings|resa|yield|per)\s*(?:per|:|-)?\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*(persone|porzioni|pezzi|biscotti|muffin|panini|fette|people|servings)?/i) ??
    text.match(/(\d+)\s*(persone|porzioni|people|servings)/i);
  if (!m) return undefined;
  const n = parseInt(m[2] && m[1] && /^\d+$/.test(m[1]) ? m[1] : m[1], 10);
  if (!n || n > 100) return undefined;
  const label = (m[3] ?? m[2] ?? "").toString();
  const lab = /^(pezzi|biscotti|muffin|panini|fette)$/i.test(label) ? label.toLowerCase() : undefined;
  return { n, label: lab };
}

function looksLikeIngredient(line: string): boolean {
  const l = replaceFractions(line.replace(/^[\s\-•*▢☐□✓✔·–—►▪●]+/, "").trim());
  if (!l || l.length > 90) return false;
  if (/^\d+\s*[.)]\s+[A-ZÀ-Ú]/.test(l) && l.length > 40) return false;
  return /^(\d|un\b|una\b|uno\b|mezzo\b|mezza\b|q\.?b\.?)/i.test(l) || /\bq\.?\s?b\.?\b/i.test(l) || /\d+\s*(g|gr|kg|ml|l)\b/i.test(l);
}

export function splitSteps(block: string): Step[] {
  const lines = block.split(/\r?\n/).map((l) => l.trim());
  const steps: string[] = [];
  let buf = "";
  const flush = () => { if (buf.trim()) steps.push(buf.trim()); buf = ""; };
  for (const l of lines) {
    if (!l) { flush(); continue; }
    const numbered = l.match(/^(?:passo|step|fase)?\s*\d+\s*[.):\-–]\s*(.*)$/i);
    if (numbered) { flush(); buf = numbered[1]; continue; }
    const bullet = l.match(/^[•*\-–▪●►]\s+(.*)$/);
    if (bullet) { flush(); buf = bullet[1]; continue; }
    buf += (buf ? " " : "") + l;
  }
  flush();
  // un unico blocco lungo → lo spezziamo per frasi
  if (steps.length === 1 && steps[0].length > 320) {
    const sentences = steps[0].split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú])/);
    const chunks: string[] = [];
    let cur = "";
    for (const s of sentences) {
      if ((cur + " " + s).trim().length > 230 && cur) { chunks.push(cur.trim()); cur = s; }
      else cur += " " + s;
    }
    if (cur.trim()) chunks.push(cur.trim());
    return chunks.map((text) => ({ id: uid(), text }));
  }
  return steps.map((text) => ({ id: uid(), text }));
}

/** Converte temperature °F in °C dentro un testo. */
export function convertTemperatures(text: string): string {
  return text.replace(/(\d{3})\s*°?\s*(?:F|gradi fahrenheit)\b/g, (_m, f: string) => `${Math.round(((+f - 32) * 5 / 9) / 5) * 5} °C`);
}

/** Interpreta un testo copiato da un sito/libro: titolo, dosi, tempi, ingredienti, passaggi, note. */
export function parseRecipeText(input: string, index: IngredientIndex = defaultIndex): DraftRecipe {
  const text = input.replace(/\r/g, "").replace(/ /g, " ");
  const lines = text.split("\n");
  let title = "";
  let servings: { n: number; label?: string } | undefined;
  let prepMin: number | undefined, cookMin: number | undefined, totalMin: number | undefined;

  type Sec = "head" | "ing" | "step" | "note";
  let sec: Sec = "head";
  const ingLines: string[] = [];
  const stepLines: string[] = [];
  const noteLines: string[] = [];
  const headLines: string[] = [];
  let sawIngHeader = false;

  for (const raw of lines) {
    const line = raw.trim();

    // metadati ("Cottura: 15 minuti", "Dosi per: 4") — prima delle intestazioni, perché
    // "Preparazione: 10 minuti" non è l'inizio dei passaggi ma il tempo di preparazione
    const meta = line.match(/^(?:[*_\s-]*)(preparazione|prep(?:\s*time)?|tempo di preparazione|cottura|cook(?:\s*time)?|tempo di cottura|tempo totale|total(?:\s*time)?|tempo|dosi per|dosi|porzioni|persone|servings|serves|resa|difficolt[aà])[*_\s]*[:：]\s*(.+)$/i);
    if (meta) {
      const k = meta[1].toLowerCase(); const v = meta[2];
      let used = false;
      if (/dosi|porzioni|persone|serves|servings|resa/.test(k)) {
        const sv = parseServings(`${k} ${v}`) ?? parseServings(v + " persone");
        if (sv) { servings = sv; used = true; }
      } else if (/difficolt/.test(k)) used = true;
      else {
        const d = parseDuration(v);
        if (d !== undefined) {
          if (/total|totale|^tempo$/.test(k)) totalMin = d;
          else if (/cottura|cook/.test(k)) cookMin = d;
          else prepMin = d;
          used = true;
        }
      }
      if (used) continue;
    }

    if (H_ING.test(line) && line.length < 60) {
      sec = "ing"; sawIngHeader = true;
      const sv = parseServings(line); if (sv && !servings) servings = sv;
      continue;
    }
    if (H_STEP.test(line) && line.length < 60) { sec = "step"; continue; }
    if (H_NOTE.test(line) && line.length < 60 && sec !== "head") { sec = "note"; continue; }
    if (!line) { if (sec === "step") stepLines.push(""); continue; }

    if (sec === "head") headLines.push(line);
    else if (sec === "ing") ingLines.push(line);
    else if (sec === "step") stepLines.push(line);
    else noteLines.push(line);
  }

  // Nessuna intestazione: euristica sulle righe che sembrano ingredienti
  if (!sawIngHeader && !stepLines.length) {
    const body = headLines.splice(0);
    const firstIng = body.findIndex((l) => looksLikeIngredient(l));
    if (firstIng >= 0) {
      headLines.push(...body.slice(0, firstIng));
      let i = firstIng;
      while (i < body.length && (looksLikeIngredient(body[i]) || groupHeader(body[i]) !== null || body[i].length < 40)) { ingLines.push(body[i]); i++; }
      stepLines.push(...body.slice(i));
    } else stepLines.push(...body);
  }

  // titolo: prima riga significativa dell'intestazione
  const titleLine = headLines.find((l) => l.length > 1 && l.length < 120 && !/^(https?:)/i.test(l));
  if (titleLine) title = titleLine.replace(/^[#*\s]+|[#*\s]+$/g, "");
  const description = headLines.filter((l) => l !== titleLine).join(" ").slice(0, 400) || undefined;
  if (!servings) servings = parseServings(headLines.join(" "));

  const ingredients = parseIngredientBlock(ingLines.join("\n"), index);
  const steps = splitSteps(convertTemperatures(stepLines.join("\n")));

  return {
    title, servings: servings?.n, servingsLabel: servings?.label, prepMin, cookMin, totalMin,
    ingredients, steps, notes: noteLines.length ? [noteLines.join(" ")] : [], description,
  };
}

// ───────────────────────── tag automatici ─────────────────────────

export const COURSES = ["antipasto", "primo", "secondo", "contorno", "piatto unico", "dolce", "zuppa", "salsa", "lievitato", "colazione", "bevanda", "snack"] as const;
export const CUISINES = ["italiana", "giapponese", "cinese", "tailandese", "indiana", "messicana", "francese", "spagnola", "greca", "mediorientale", "americana", "coreana", "vegetariana", "internazionale"] as const;

/** Suggerisce portata e tag in base a titolo, ingredienti e tempi. */
export function suggestClassification(r: Pick<Recipe, "title" | "ingredients" | "totalMin" | "prepMin" | "cookMin" | "steps">, index: IngredientIndex = defaultIndex): { course?: string; tags: string[]; difficulty: Difficulty } {
  const t = r.title.toLowerCase();
  const cats = new Set<string>();
  const tags = new Set<string>();
  for (const ing of r.ingredients) {
    const info = index.get(ing.ref) ?? index.find(ing.name);
    if (info) cats.add(info.cat);
  }
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  let course: string | undefined;
  if (has("torta", "biscott", "crostata", "tiramis", "budino", "dolce", "muffin", "plumcake", "panna cotta", "gelato", "cheesecake", "brownie", "crema", "cookie", "ciambella", "crepes", "pancake", "mousse")) course = "dolce";
  else if (has("zuppa", "minestra", "minestrone", "vellutata", "crema di", "passato", "ribollita", "brodo")) course = "zuppa";
  else if (has("pizza", "focaccia", "pane", "panini", "grissini", "brioche")) course = "lievitato";
  else if (has("risotto", "pasta", "spaghetti", "lasagne", "gnocchi", "tagliatelle", "penne", "ravioli", "tortell", "cannelloni", "ramen", "udon", "riso")) course = "primo";
  else if (has("insalata", "contorno", "verdure", "patate")) course = "contorno";
  else if (has("salsa", "pesto", "sugo", "ragù", "ragu", "maionese")) course = "salsa";
  else if (has("bruschett", "crostini", "antipast", "tartine", "frittata")) course = "antipasto";
  else if (cats.has("carne") || cats.has("pesce")) course = "secondo";

  if (has("pasta", "spaghetti", "penne", "tagliatelle", "lasagne", "fusilli", "rigatoni")) tags.add("pasta");
  if (has("risotto", "riso")) tags.add("riso");
  if (has("torta", "plumcake", "ciambella", "crostata")) tags.add("torta");
  if (has("zuppa", "minestra", "minestrone", "vellutata")) tags.add("zuppa");
  if (has("insalata")) tags.add("insalata");

  const total = r.totalMin ?? ((r.prepMin ?? 0) + (r.cookMin ?? 0) || undefined);
  const n = r.ingredients.length;
  const s = r.steps.length;
  let difficulty: Difficulty = "media";
  if ((total !== undefined && total <= 30 && n <= 8) || (n <= 6 && s <= 4)) difficulty = "facile";
  else if ((total !== undefined && total > 150) || n > 18 || s > 12) difficulty = "difficile";
  return { course, tags: [...tags], difficulty };
}
