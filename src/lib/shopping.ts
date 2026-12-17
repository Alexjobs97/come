import type { PantryItem, Recipe, ShoppingItem, Unit } from "../types";
import { IngredientIndex, defaultIndex, AISLE_ORDER } from "./ingredients";
import { DEFAULT_STAPLES, keyOf, matchRecipe, restockCandidates } from "./pantry";
import { scaleIngredient } from "./quantity";
import { uid } from "./text";
import { toGrams } from "./units";

const isMass = (u: Unit) => u === "g" || u === "kg";
const isVol = (u: Unit) => u === "ml" || u === "l";
const toBase = (u: Unit, q: number) => (u === "kg" || u === "l" ? q * 1000 : q);
const fromBase = (u: Unit): Unit => (u === "kg" ? "g" : u === "l" ? "ml" : u);

/** Somma due quantità se confrontabili: restituisce null se unità incompatibili. */
function combine(a: { qty: number | null; unit: Unit }, b: { qty: number | null; unit: Unit }): { qty: number | null; unit: Unit } | null {
  if (a.qty === null && b.qty === null) return { qty: null, unit: a.unit };
  if (a.qty === null) return { qty: b.qty, unit: b.unit };
  if (b.qty === null) return { qty: a.qty, unit: a.unit };
  if (a.unit === b.unit) return { qty: a.qty + b.qty, unit: a.unit };
  if ((isMass(a.unit) && isMass(b.unit)) || (isVol(a.unit) && isVol(b.unit))) return { qty: toBase(a.unit, a.qty) + toBase(b.unit, b.qty), unit: fromBase(a.unit) };
  return null;
}

export interface AddOptions {
  /** scala le quantità (porzioni scelte / porzioni della ricetta) */
  factor?: number;
  /** non aggiungere quello che c'è già in dispensa */
  skipPantry?: boolean;
  pantry?: PantryItem[];
  staples?: string[];
  index?: IngredientIndex;
  now?: number;
}

/**
 * Aggiunge gli ingredienti di una ricetta alla lista della spesa.
 * Le righe uguali si sommano; quelle già spuntate restano e ne nasce una nuova (hai già comprato la prima).
 */
export function addRecipeToList(list: ShoppingItem[], recipe: Recipe, opts: AddOptions = {}): { list: ShoppingItem[]; changed: ShoppingItem[]; added: number } {
  const index = opts.index ?? defaultIndex;
  const now = opts.now ?? Date.now();
  const factor = opts.factor ?? 1;
  const staples = opts.staples ?? DEFAULT_STAPLES;
  const match = opts.skipPantry && opts.pantry ? matchRecipe(recipe, opts.pantry, staples, factor, index) : null;
  const next = [...list];
  const changed: ShoppingItem[] = [];
  let added = 0;
  const stapleKeys = new Set(staples.map((s) => keyOf({ name: s }, index)));

  for (const ing of recipe.ingredients) {
    if (ing.optional) continue;
    if (stapleKeys.has(keyOf(ing, index)) && ing.qty === null) continue; // sale q.b. non va in lista
    let { qty, unit } = scaleIngredient(ing, factor, true);
    if (match) {
      const c = match.checks.find((x) => x.ing.id === ing.id);
      if (c?.status === "ok") continue;
      if (c?.status === "partial" && c.missingQty !== undefined && qty !== null) qty = c.missingQty;
    }
    const k = keyOf(ing, index);
    const ix = next.findIndex((s) => !s.deleted && !s.checked && keyOf(s, index) === k && combine({ qty: s.qty, unit: s.unit }, { qty, unit }) !== null);
    if (ix >= 0) {
      const c = combine({ qty: next[ix].qty, unit: next[ix].unit }, { qty, unit })!;
      const prev = next[ix];
      const item: ShoppingItem = {
        ...prev, qty: c.qty, unit: c.unit, updatedAt: now,
        fromRecipes: Array.from(new Set([...(prev.fromRecipes ?? []), recipe.title])),
      };
      next[ix] = item; changed.push(item);
    } else {
      const item: ShoppingItem = {
        id: uid(), name: ing.name, ref: ing.ref ?? index.find(ing.name)?.id, qty, unit,
        checked: false, fromRecipes: [recipe.title], updatedAt: now,
      };
      next.push(item); changed.push(item); added++;
    }
  }
  return { list: next, changed, added };
}

/** Aggiunge (o somma) una voce manuale. */
export function addManualItem(list: ShoppingItem[], name: string, qty: number | null, unit: Unit, index: IngredientIndex = defaultIndex, now = Date.now()): { list: ShoppingItem[]; item: ShoppingItem } {
  const info = index.find(name);
  const probe = { name, ref: info?.id };
  const k = keyOf(probe, index);
  const ix = list.findIndex((s) => !s.deleted && !s.checked && keyOf(s, index) === k && combine({ qty: s.qty, unit: s.unit }, { qty, unit }) !== null);
  if (ix >= 0) {
    const c = combine({ qty: list[ix].qty, unit: list[ix].unit }, { qty, unit })!;
    const item = { ...list[ix], qty: c.qty, unit: c.unit, updatedAt: now };
    const copy = [...list]; copy[ix] = item;
    return { list: copy, item };
  }
  const item: ShoppingItem = { id: uid(), name: name.trim(), ref: info?.id, qty, unit, checked: false, updatedAt: now };
  return { list: [...list, item], item };
}

/** Suggerimenti "stanno finendo": voci di dispensa finite o sotto soglia che non sono già in lista. */
export function restockSuggestions(pantry: PantryItem[], list: ShoppingItem[], index: IngredientIndex = defaultIndex): PantryItem[] {
  const inList = new Set(list.filter((s) => !s.deleted && !s.checked).map((s) => keyOf(s, index)));
  return restockCandidates(pantry).filter((p) => !inList.has(keyOf(p, index)));
}

/** Voci della lista raggruppate per reparto, nell'ordine del supermercato. */
export function groupByAisle(list: ShoppingItem[], index: IngredientIndex = defaultIndex): Array<{ cat: string; items: ShoppingItem[] }> {
  const groups = new Map<string, ShoppingItem[]>();
  for (const s of list) {
    if (s.deleted) continue;
    const cat = (index.get(s.ref) ?? index.find(s.name))?.cat ?? "altro";
    groups.set(cat, [...(groups.get(cat) ?? []), s]);
  }
  return [...groups.entries()]
    .sort((a, b) => AISLE_ORDER.indexOf(a[0]) - AISLE_ORDER.indexOf(b[0]))
    .map(([cat, items]) => ({ cat, items: items.sort((a, b) => Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name, "it")) }));
}

/** Quando spunti una voce: la sposta in dispensa (quantità nota → la somma). */
export function pantryFromShopping(s: ShoppingItem, index: IngredientIndex = defaultIndex, now = Date.now()): PantryItem {
  const info = index.get(s.ref) ?? index.find(s.name);
  return { id: uid(), name: s.name, ref: s.ref ?? info?.id, qty: s.qty, unit: s.unit, updatedAt: now };
}

export const _toGrams = toGrams;
