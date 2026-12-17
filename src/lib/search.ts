import type { Recipe } from "../types";
import { IngredientIndex, defaultIndex } from "./ingredients";
import { wordMatches, words } from "./text";

/**
 * Ricerca con connettori logici.
 *
 *   pasta o riso, patate, no carne   →   (pasta OR riso) AND patate AND NOT carne
 *
 * Regole (dalla precedenza più bassa alla più alta):
 *   E  :  "," · "e" · "and" · "&" · "+"            (anche tra parentesi)
 *   O  :  "o" · "oppure" · "or" · "|" · "/"
 *   NO :  "no" · "non" · "senza" · "not" · "-" · "!"   davanti a un termine o a una (parentesi)
 * Un "termine" è una o più parole (es. "pomodori pelati"): le parole devono comparire tutte.
 */

export type Node =
  | { t: "term"; words: string[]; raw: string }
  | { t: "not"; n: Node }
  | { t: "and"; ns: Node[] }
  | { t: "or"; ns: Node[] };

type Tok = { k: "(" | ")" | "and" | "or" | "not" | "w"; v: string };

const AND_WORDS = new Set(["e", "and", "ed"]);
const OR_WORDS = new Set(["o", "or", "oppure", "ovvero"]);
const NOT_WORDS = new Set(["no", "non", "senza", "not", "niente", "escludi"]);

function tokenize(input: string): Tok[] {
  const toks: Tok[] = [];
  const s = input.replace(/[“”«»]/g, '"');
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "(") { toks.push({ k: "(", v: c }); i++; continue; }
    if (c === ")") { toks.push({ k: ")", v: c }); i++; continue; }
    if (c === "," || c === ";" || c === "&" || c === "+") { toks.push({ k: "and", v: c }); i++; continue; }
    if (c === "|" || c === "/") { toks.push({ k: "or", v: c }); i++; continue; }
    if (c === "!" || (c === "-" && (i === 0 || /[\s(,;|/]/.test(s[i - 1])))) { toks.push({ k: "not", v: c }); i++; continue; }
    if (c === '"') {
      const end = s.indexOf('"', i + 1);
      const phrase = s.slice(i + 1, end === -1 ? undefined : end);
      toks.push({ k: "w", v: phrase });
      i = end === -1 ? s.length : end + 1;
      continue;
    }
    let j = i;
    while (j < s.length && !/[\s(),;&+|/!"]/.test(s[j]) && !(s[j] === "-" && j > i && false)) j++;
    const w = s.slice(i, j);
    i = j;
    const lw = w.toLowerCase();
    if (AND_WORDS.has(lw)) toks.push({ k: "and", v: w });
    else if (OR_WORDS.has(lw)) toks.push({ k: "or", v: w });
    else if (NOT_WORDS.has(lw)) toks.push({ k: "not", v: w });
    else toks.push({ k: "w", v: w });
  }
  return toks;
}

class Parser {
  private p = 0;
  constructor(private toks: Tok[]) {}
  private peek() { return this.toks[this.p]; }
  parse(): Node | null {
    const n = this.and();
    return n;
  }
  private and(): Node | null {
    const parts: Node[] = [];
    let first = this.or();
    if (first) parts.push(first);
    while (this.peek()) {
      const t = this.peek();
      if (t.k === ")") break;
      if (t.k === "and") { this.p++; const n = this.or(); if (n) parts.push(n); continue; }
      // niente connettore tra due gruppi (es. dopo una parentesi): E implicita
      const n = this.or();
      if (!n) { this.p++; continue; }
      parts.push(n);
    }
    if (!parts.length) return null;
    return parts.length === 1 ? parts[0] : { t: "and", ns: parts };
  }
  private or(): Node | null {
    const parts: Node[] = [];
    const first = this.unary();
    if (first) parts.push(first);
    while (this.peek()?.k === "or") {
      this.p++;
      const n = this.unary();
      if (n) parts.push(n);
    }
    if (!parts.length) return null;
    return parts.length === 1 ? parts[0] : { t: "or", ns: parts };
  }
  private unary(): Node | null {
    const t = this.peek();
    if (!t) return null;
    if (t.k === "not") {
      this.p++;
      const n = this.unary();
      return n ? { t: "not", n } : null;
    }
    if (t.k === "(") {
      this.p++;
      const n = this.and();
      if (this.peek()?.k === ")") this.p++;
      return n;
    }
    if (t.k === "w") {
      const raw: string[] = [];
      while (this.peek()?.k === "w") raw.push(this.toks[this.p++].v);
      const ws = words(raw.join(" "));
      if (!ws.length) return null;
      return { t: "term", words: ws, raw: raw.join(" ") };
    }
    return null;
  }
}

export function parseQuery(input: string): Node | null {
  const toks = tokenize(input);
  if (!toks.length) return null;
  try { return new Parser(toks).parse(); } catch { return null; }
}

/** Descrizione leggibile della ricerca interpretata, es. "(pasta O riso) E patate E NON carne". */
export function describeQuery(n: Node | null, top = true): string {
  if (!n) return "";
  switch (n.t) {
    case "term": return n.raw;
    case "not": return "NON " + (n.n.t === "term" ? describeQuery(n.n, false) : "(" + describeQuery(n.n, true) + ")");
    case "or": { const s = n.ns.map((x) => describeQuery(x, false)).join(" O "); return top ? s : `(${s})`; }
    case "and": { const s = n.ns.map((x) => describeQuery(x, false)).join(" E "); return top ? s : `(${s})`; }
  }
}

// ───────────────────────── documento ricercabile di una ricetta ─────────────────────────

export interface SearchDoc { all: string[]; title: string[]; }

/** Tutte le parole su cui si può cercare: titolo, tag, cucina, portata, ingredienti (+ nome e categorie del dizionario). */
export function buildDoc(r: Recipe, index: IngredientIndex = defaultIndex): SearchDoc {
  const title = words(r.title);
  const all = new Set<string>(title);
  const add = (s?: string) => { if (s) for (const w of words(s)) all.add(w); };
  add(r.cuisine); add(r.course); add(r.difficulty); add(r.description);
  for (const t of r.tags) add(t);
  let hasMeat = false, hasFish = false, hasDairy = false, hasEgg = false, hasHoney = false;
  for (const ing of r.ingredients) {
    add(ing.name); add(ing.group);
    const info = index.get(ing.ref) ?? index.find(ing.name);
    if (info) {
      add(info.name); add(info.cat);
      for (const t of info.tags ?? []) {
        add(t);
        if (t === "carne") hasMeat = true;
        if (t === "pesce") hasFish = true;
        if (t === "latticini") hasDairy = true;
        if (t === "uova") hasEgg = true;
        if (t === "miele") hasHoney = true;
      }
    }
  }
  if (!hasMeat && !hasFish) all.add("vegetariano"), all.add("vegetariana");
  if (!hasMeat && !hasFish && !hasDairy && !hasEgg && !hasHoney) all.add("vegano"), all.add("vegana");
  if (isQuick(r)) all.add("veloce"), all.add("veloci"), all.add("rapida"), all.add("rapido");
  if (r.favorite) all.add("preferita"), all.add("preferite"), all.add("preferiti");
  return { all: [...all], title };
}

export const totalTime = (r: Recipe): number | undefined => r.totalMin ?? ((r.prepMin ?? 0) + (r.cookMin ?? 0) || undefined);
export const isQuick = (r: Recipe): boolean => { const t = totalTime(r); return t !== undefined && t <= 30; };

function termMatches(doc: SearchDoc, ws: string[]): boolean {
  return ws.every((w) => doc.all.some((c) => wordMatches(w, c)));
}

export function evaluate(n: Node, doc: SearchDoc): boolean {
  switch (n.t) {
    case "term": return termMatches(doc, n.words);
    case "not": return !evaluate(n.n, doc);
    case "and": return n.ns.every((x) => evaluate(x, doc));
    case "or": return n.ns.some((x) => evaluate(x, doc));
  }
}

const docCache = new WeakMap<Recipe, { idx: IngredientIndex; doc: SearchDoc }>();
function docFor(r: Recipe, index: IngredientIndex): SearchDoc {
  const c = docCache.get(r);
  if (c && c.idx === index) return c.doc;
  const doc = buildDoc(r, index);
  docCache.set(r, { idx: index, doc });
  return doc;
}

/** Filtra le ricette con la query e le ordina: prima chi ha il titolo che combacia. */
export function searchRecipes(recipes: Recipe[], query: string, index: IngredientIndex = defaultIndex): Recipe[] {
  const ast = parseQuery(query);
  if (!ast) return recipes;
  const pos = positiveWords(ast);
  const hits = recipes.filter((r) => evaluate(ast, docFor(r, index)));
  if (!pos.length) return hits;
  const score = (r: Recipe) => {
    const d = docFor(r, index);
    return pos.reduce((s, w) => s + (d.title.some((c) => wordMatches(w, c)) ? 2 : 0), 0);
  };
  return hits.map((r, i) => ({ r, i, s: score(r) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.r);
}

function positiveWords(n: Node, neg = false): string[] {
  switch (n.t) {
    case "term": return neg ? [] : n.words;
    case "not": return positiveWords(n.n, !neg);
    case "and": case "or": return n.ns.flatMap((x) => positiveWords(x, neg));
  }
}
