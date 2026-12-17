import type { Nutrients } from "../types";
import { parseNutrientString } from "./nutrition";
import { DraftRecipe, parseDuration, parseIngredientLine, parseRecipeText, parseServings, convertTemperatures } from "./parser";
import { IngredientIndex, defaultIndex } from "./ingredients";
import { uid } from "./text";

/** Bozza di ricetta importata da una pagina web, con i campi extra utili all'editor. */
export interface ImportedRecipe extends DraftRecipe {
  imageUrl?: string;
  cuisine?: string;
  course?: string;
  keywords: string[];
  nutritionSource?: Partial<Nutrients>;
  source?: string;
  /** "jsonld" = dati strutturati (affidabile) · "testo" = estratto dal testo della pagina (da controllare) */
  method: "jsonld" | "testo";
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", deg: "°", frac12: "½", frac14: "¼", frac34: "¾", agrave: "à", egrave: "è", eacute: "é", igrave: "ì", ograve: "ò", ugrave: "ù", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', ndash: "–", mdash: "—", hellip: "…" };
export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z0-9]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m);
}
const clean = (s: unknown): string => decodeEntities(String(s ?? "")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

// ───────────────────────── JSON-LD ─────────────────────────

function jsonLdBlocks(html: string): unknown[] {
  const out: unknown[] = [];
  const re = /<script[^>]+type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const raw = m[1].trim().replace(/^<!\[CDATA\[|\]\]>$/g, "");
    try { out.push(JSON.parse(raw)); }
    catch {
      try { out.push(JSON.parse(raw.replace(/,\s*([}\]])/g, "$1").replace(/[\u0000-\u001f]+/g, " "))); } catch { /* blocco illeggibile: lo salto */ }
    }
  }
  return out;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const typeOf = (o: Obj): string[] => ([] as unknown[]).concat(o["@type"] ?? []).map(String);

function findRecipeNode(data: unknown): Obj | null {
  const stack: unknown[] = [data];
  while (stack.length) {
    const x = stack.pop();
    if (Array.isArray(x)) { stack.push(...x); continue; }
    if (!isObj(x)) continue;
    if (typeOf(x).some((t) => /(^|\/)Recipe$/i.test(t))) return x;
    if (x["@graph"]) stack.push(x["@graph"]);
    if (x["mainEntity"]) stack.push(x["mainEntity"]);
    if (x["itemListElement"]) stack.push(x["itemListElement"]);
  }
  return null;
}

const asList = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

function instructions(v: unknown): string[] {
  const out: string[] = [];
  for (const x of asList(v)) {
    if (typeof x === "string") {
      const t = clean(x.replace(/<\/(p|li|div)>|<br\s*\/?>/gi, "\n"));
      const parts = decodeEntities(x.replace(/<\/(p|li|div)>|<br\s*\/?>/gi, "\n")).replace(/<[^>]+>/g, "").split(/\n+/).map((s) => s.trim()).filter(Boolean);
      if (parts.length > 1) out.push(...parts.map((p) => p.replace(/^\d+\s*[.)]\s*/, ""))); else if (t) out.push(t);
    } else if (isObj(x)) {
      if (x.itemListElement) out.push(...instructions(x.itemListElement));
      else if (x.text) out.push(...instructions(String(x.text)));
      else if (x.name) out.push(clean(x.name));
    }
  }
  return out;
}

function imageUrlOf(v: unknown): string | undefined {
  for (const x of asList(v)) {
    if (typeof x === "string") return x;
    if (isObj(x) && typeof x.url === "string") return x.url;
  }
  return undefined;
}

function nutritionOf(v: unknown): Partial<Nutrients> | undefined {
  if (!isObj(v)) return undefined;
  const g = (k: string) => parseNutrientString(v[k]);
  const sodium = g("sodiumContent");
  const out: Partial<Nutrients> = {
    kcal: g("calories"), protein: g("proteinContent"), carbs: g("carbohydrateContent"),
    sugars: g("sugarContent"), fat: g("fatContent"), satFat: g("saturatedFatContent"), fiber: g("fiberContent"),
    salt: sodium !== undefined ? sodium * 2.5 : undefined,
  };
  for (const k of Object.keys(out) as Array<keyof Nutrients>) if (out[k] === undefined) delete out[k];
  return Object.keys(out).length ? out : undefined;
}

const COURSE_MAP: Array<[RegExp, string]> = [
  [/dolc|dessert|torte|biscott/i, "dolce"], [/prim[oi]/i, "primo"], [/second[oi]/i, "secondo"], [/contorn/i, "contorno"],
  [/antipast|appetizer|starter/i, "antipasto"], [/zupp|soup|minestr/i, "zuppa"], [/main|piatt[oi] uni/i, "piatto unico"],
  [/lievitat|pane|pizza|bread/i, "lievitato"], [/salse|sauce/i, "salsa"], [/colazion|breakfast/i, "colazione"],
];
export const guessCourse = (s: string): string | undefined => COURSE_MAP.find(([re]) => re.test(s))?.[1];

export function draftFromJsonLd(node: Obj, index: IngredientIndex = defaultIndex): ImportedRecipe {
  const yieldRaw = asList(node.recipeYield).map(String).join(" ");
  const sv = parseServings(/persone|porzioni|servings|pezzi|biscotti|muffin|panini|fette/i.test(yieldRaw) ? yieldRaw : `${yieldRaw} persone`)
    ?? (/^\s*\d+\s*$/.test(yieldRaw) ? { n: parseInt(yieldRaw, 10) } : undefined);
  const ingredients = asList(node.recipeIngredient).map((l) => parseIngredientLine(clean(l), index)).filter((x): x is NonNullable<typeof x> => !!x);
  const steps = instructions(node.recipeInstructions).map((t) => ({ id: uid(), text: convertTemperatures(t) }));
  const cuisine = asList(node.recipeCuisine).map(clean).filter(Boolean)[0];
  const category = asList(node.recipeCategory).map(clean).join(", ");
  const kw = asList(node.keywords).flatMap((k) => decodeEntities(String(k)).split(/,|;/)).map((k) => clean(k).toLowerCase()).filter((k) => k && k.length < 30);
  return {
    title: clean(node.name), description: clean(node.description) || undefined,
    servings: sv?.n, servingsLabel: sv?.label,
    prepMin: parseDuration(node.prepTime as string), cookMin: parseDuration(node.cookTime as string), totalMin: parseDuration(node.totalTime as string),
    ingredients, steps, notes: [],
    imageUrl: imageUrlOf(node.image), cuisine: cuisine?.toLowerCase(), course: guessCourse(category),
    keywords: [...new Set(kw)].slice(0, 12), nutritionSource: nutritionOf(node.nutrition), method: "jsonld",
  };
}

// ───────────────────────── fallback: testo della pagina ─────────────────────────

export function htmlToText(html: string): { title: string; text: string } {
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1];
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title = clean(h1 ?? og ?? t ?? "").replace(/\s*[|\-–—]\s*[^|\-–—]{2,40}$/, "");
  const body = html
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe|button)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|ul|ol)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decodeEntities(body).split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).filter(Boolean).join("\n");
  return { title, text };
}

/** Estrae una ricetta da una pagina HTML: JSON-LD se c'è, altrimenti euristica sul testo. */
export function extractRecipeFromHtml(html: string, url?: string, index: IngredientIndex = defaultIndex): ImportedRecipe {
  for (const block of jsonLdBlocks(html)) {
    const node = findRecipeNode(block);
    if (node) {
      const d = draftFromJsonLd(node, index);
      if (d.ingredients.length || d.steps.length) return { ...d, source: url };
    }
  }
  const { title, text } = htmlToText(html);
  const draft = parseRecipeText(text, index);
  return { ...draft, title: title || draft.title, keywords: [], method: "testo", source: url };
}
