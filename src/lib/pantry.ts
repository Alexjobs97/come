import type { Ingredient, PantryItem, Recipe, Unit } from "../types";
import { IngredientIndex, defaultIndex } from "./ingredients";
import { scaleIngredient } from "./quantity";
import { norm, words, wordMatches } from "./text";
import { toGrams } from "./units";

/** Ingredienti che si danno per scontati (non contano come "mancanti"). Modificabili nelle impostazioni. */
export const DEFAULT_STAPLES = ["acqua", "sale", "pepe"];

/** Chiave stabile di un ingrediente: id del dizionario oppure nome normalizzato. */
export function keyOf(x: { ref?: string; name: string }, index: IngredientIndex = defaultIndex): string {
  const id = x.ref ?? index.find(x.name)?.id;
  // tuorli e albumi si ottengono dalle uova: in dispensa e nella spesa contano come uova
  if (id && EGG_PARTS.has(id)) return "uova";
  return id ?? "~" + norm(x.name);
}
const EGG_PARTS = new Set(["tuorlo", "albume"]);

export type Availability = "ok" | "partial" | "missing";

export interface IngredientCheck {
  ing: Ingredient;
  status: Availability;
  /** quanto manca, nella stessa unità della ricetta (solo per "partial") */
  missingQty?: number;
  unit: Unit;
  staple?: boolean;
}

export interface RecipeMatch {
  recipe: Recipe;
  checks: IngredientCheck[];
  /** 0..1 — quota di ingredienti disponibili (parziali valgono in proporzione) */
  score: number;
  missing: IngredientCheck[];
  /** quanti ingredienti non-scontati mancano del tutto o in parte */
  missingCount: number;
  expiring: string[]; // ingredienti in scadenza che la ricetta userebbe
}

const daysUntil = (iso?: string): number | null => {
  if (!iso) return null;
  const d = new Date(iso + "T12:00:00");
  return Number.isNaN(+d) ? null : Math.round((+d - Date.now()) / 86400000);
};

/** Mappa chiave → voce di dispensa con quantità disponibile (somma se ce n'è più di una riga). */
function pantryMap(pantry: PantryItem[], index: IngredientIndex): Map<string, PantryItem[]> {
  const m = new Map<string, PantryItem[]>();
  for (const p of pantry) {
    if (p.deleted) continue;
    if (p.qty === 0) continue; // finito
    const k = keyOf(p, index);
    const a = m.get(k) ?? [];
    a.push(p);
    m.set(k, a);
  }
  return m;
}

/** Controlla un ingrediente (già scalato) rispetto alla dispensa. */
export function checkIngredient(
  ing: Ingredient, qty: number | null, unit: Unit, map: Map<string, PantryItem[]>, staples: Set<string>, index: IngredientIndex,
): IngredientCheck {
  const key = keyOf(ing, index);
  const staple = staples.has(key);
  const rows = map.get(key);
  if (staple) return { ing, status: "ok", unit, staple: true };
  if (!rows?.length) return { ing, status: "missing", unit };
  if (qty === null) return { ing, status: "ok", unit };
  const info = index.get(ing.ref) ?? index.find(ing.name);
  const need = toGrams(qty, unit, info);
  let have = 0;
  let unknown = false;
  for (const r of rows) {
    if (r.qty === null) { unknown = true; continue; }
    const g = toGrams(r.qty, r.unit, info);
    if (g === null) {
      // unità non confrontabili (es. pz vs g senza peso medio): se uguali le sommiamo
      if (r.unit === unit) have += r.qty; else unknown = true;
      if (need === null && r.unit === unit) continue;
    } else have += g;
  }
  if (unknown && have === 0) return { ing, status: "ok", unit }; // "ce n'è" ma non so quanto: do il beneficio del dubbio
  const needV = need ?? qty;
  if (have + 1e-9 >= needV * 0.98) return { ing, status: "ok", unit };
  const ratio = need !== null && need > 0 ? (needV - have) / need : 1;
  const missingQty = qty * Math.max(0, Math.min(1, ratio));
  return { ing, status: "partial", missingQty, unit };
}

/** Quanto bene una ricetta si può fare con ciò che c'è in dispensa. */
export function matchRecipe(
  recipe: Recipe, pantry: PantryItem[], staples: string[] = DEFAULT_STAPLES,
  factor = 1, index: IngredientIndex = defaultIndex,
): RecipeMatch {
  const map = pantryMap(pantry, index);
  const stapleSet = new Set(staples.map((s) => keyOf({ name: s }, index)));
  const checks: IngredientCheck[] = [];
  let have = 0, weight = 0;
  const expiring: string[] = [];
  for (const ing of recipe.ingredients) {
    if (ing.optional) continue;
    const { qty, unit } = scaleIngredient(ing, factor, true);
    const c = checkIngredient(ing, qty, unit, map, stapleSet, index);
    checks.push(c);
    if (c.staple) continue;
    weight += 1;
    if (c.status === "ok") have += 1;
    else if (c.status === "partial") have += 0.5;
    const rows = map.get(keyOf(ing, index));
    if (rows?.some((r) => { const d = daysUntil(r.expiry); return d !== null && d <= 3; })) expiring.push(ing.name);
  }
  const missing = checks.filter((c) => !c.staple && c.status !== "ok");
  return { recipe, checks, score: weight ? have / weight : 1, missing, missingCount: missing.length, expiring };
}

/**
 * Ricette consigliate: prima quelle completamente realizzabili, poi quelle a cui manca poco.
 * Ordina per punteggio, ingredienti in scadenza usati e meno ingredienti mancanti.
 */
export function suggestRecipes(
  recipes: Recipe[], pantry: PantryItem[], staples: string[] = DEFAULT_STAPLES, index: IngredientIndex = defaultIndex,
): RecipeMatch[] {
  const live = pantry.filter((p) => !p.deleted && p.qty !== 0);
  if (!live.length) return [];
  return recipes
    .filter((r) => !r.deleted)
    .map((r) => matchRecipe(r, pantry, staples, 1, index))
    .filter((m) => m.score > 0.3 && m.checks.some((c) => !c.staple && c.status !== "missing"))
    .sort((a, b) =>
      (a.missingCount === 0 ? 0 : 1) - (b.missingCount === 0 ? 0 : 1) ||
      b.expiring.length - a.expiring.length ||
      b.score - a.score ||
      a.missingCount - b.missingCount);
}

// ───────────────────────── consumo dopo aver cucinato ─────────────────────────

export interface ConsumeResult { updated: PantryItem[]; finished: PantryItem[]; low: PantryItem[]; }

/** Sottrae dalla dispensa gli ingredienti usati cucinando (alle dosi scelte). */
export function consumeForRecipe(
  recipe: Recipe, factor: number, pantry: PantryItem[], staples: string[] = DEFAULT_STAPLES,
  index: IngredientIndex = defaultIndex, now = Date.now(),
): ConsumeResult {
  const stapleSet = new Set(staples.map((s) => keyOf({ name: s }, index)));
  const updated: PantryItem[] = [];
  const finished: PantryItem[] = [];
  const low: PantryItem[] = [];
  const byKey = new Map<string, PantryItem[]>();
  for (const p of pantry) if (!p.deleted && p.qty !== 0) {
    const k = keyOf(p, index);
    byKey.set(k, [...(byKey.get(k) ?? []), p]);
  }
  for (const ing of recipe.ingredients) {
    if (ing.qty === null) continue;
    const key = keyOf(ing, index);
    if (stapleSet.has(key)) continue;
    const rows = byKey.get(key);
    if (!rows) continue;
    const info = index.get(ing.ref) ?? index.find(ing.name);
    let needG = toGrams(ing.qty * factor, ing.unit, info);
    let needRaw = ing.qty * factor;
    for (const row of rows) {
      if (row.qty === null) continue; // quantità ignota: non la tocco
      let newQty: number;
      if (needG !== null && toGrams(row.qty, row.unit, info) !== null) {
        const haveG = toGrams(row.qty, row.unit, info)!;
        const used = Math.min(haveG, needG);
        needG -= used;
        newQty = Math.max(0, row.qty * (1 - used / haveG));
      } else if (row.unit === ing.unit) {
        const used = Math.min(row.qty, needRaw);
        needRaw -= used;
        newQty = row.qty - used;
      } else continue;
      newQty = Math.round(newQty * 100) / 100;
      const next: PantryItem = { ...row, qty: newQty, updatedAt: now };
      updated.push(next);
      if (newQty <= 0) finished.push(next);
      else if (row.minQty !== undefined && newQty < row.minQty) low.push(next);
      if ((needG ?? needRaw) <= 1e-6) break;
    }
  }
  return { updated, finished, low };
}

/** Voci di dispensa da riacquistare: finite (qty 0) o sotto la soglia minima. */
export function restockCandidates(pantry: PantryItem[]): PantryItem[] {
  return pantry.filter((p) => !p.deleted && (p.qty === 0 || (p.qty !== null && p.minQty !== undefined && p.qty < p.minQty)));
}

/** Unisce una nuova voce a quelle esistenti (stessa chiave e unità confrontabile → somma). */
export function mergePantryItem(list: PantryItem[], add: PantryItem, index: IngredientIndex = defaultIndex): { item: PantryItem; isNew: boolean } {
  const k = keyOf(add, index);
  const existing = list.find((p) => !p.deleted && keyOf(p, index) === k && (p.unit === add.unit || (isMassOrVol(p.unit) && isMassOrVol(add.unit) && sameFamily(p.unit, add.unit))));
  if (!existing) return { item: add, isNew: true };
  if (existing.qty === null || add.qty === null) return { item: { ...existing, qty: existing.qty ?? add.qty, updatedAt: add.updatedAt }, isNew: false };
  const base = (u: Unit, q: number) => (u === "kg" || u === "l" ? q * 1000 : q);
  const unit: Unit = existing.unit === "kg" ? "g" : existing.unit === "l" ? "ml" : existing.unit;
  const qty = base(existing.unit, existing.qty) + base(add.unit, add.qty);
  return { item: { ...existing, unit, qty, expiry: add.expiry ?? existing.expiry, updatedAt: add.updatedAt }, isNew: false };
}
const isMassOrVol = (u: Unit) => u === "g" || u === "kg" || u === "ml" || u === "l";
const sameFamily = (a: Unit, b: Unit) => ((a === "g" || a === "kg") && (b === "g" || b === "kg")) || ((a === "ml" || a === "l") && (b === "ml" || b === "l"));

/** Nomi → parole per un controllo veloce (usato dalla scansione scontrino). */
export const nameWords = (s: string) => words(s);
