import type { Ingredient, Nutrients, Recipe } from "../types";
import { IngredientIndex, defaultIndex } from "./ingredients";
import { toGrams } from "./units";

export const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, sugars: 0, fat: 0, satFat: 0, fiber: 0, salt: 0 };

export const NUTRIENT_LABEL: Record<keyof Nutrients, { label: string; unit: string }> = {
  kcal: { label: "Energia", unit: "kcal" },
  fat: { label: "Grassi", unit: "g" },
  satFat: { label: "di cui saturi", unit: "g" },
  carbs: { label: "Carboidrati", unit: "g" },
  sugars: { label: "di cui zuccheri", unit: "g" },
  fiber: { label: "Fibre", unit: "g" },
  protein: { label: "Proteine", unit: "g" },
  salt: { label: "Sale", unit: "g" },
};

export interface NutritionResult {
  total: Nutrients;
  perServing: Nutrients;
  /** quota (0-1) degli ingredienti con quantità che è stato possibile calcolare */
  coverage: number;
  counted: number;
  /** ingredienti non conteggiati (sconosciuti, q.b., senza peso) con il motivo */
  skipped: Array<{ name: string; reason: "sconosciuto" | "q.b." | "peso non stimabile" }>;
  /** grammi totali conteggiati */
  grams: number;
}

function add(a: Nutrients, b: Nutrients, k = 1): Nutrients {
  return {
    kcal: a.kcal + b.kcal * k, protein: a.protein + b.protein * k, carbs: a.carbs + b.carbs * k,
    sugars: a.sugars + b.sugars * k, fat: a.fat + b.fat * k, satFat: a.satFat + b.satFat * k,
    fiber: a.fiber + b.fiber * k, salt: a.salt + b.salt * k,
  };
}

/** Valori nutrizionali di una singola riga ingrediente (a quantità piena). */
export function nutrientsOf(ing: Ingredient, index: IngredientIndex = defaultIndex): { n: Nutrients; grams: number } | null {
  const info = index.get(ing.ref) ?? index.find(ing.name);
  if (!info || ing.qty === null) return null;
  const g = toGrams(ing.qty, ing.unit, info);
  if (g === null) return null;
  return { n: add(ZERO, info.per100, g / 100), grams: g };
}

/** Calcola i valori nutrizionali di una ricetta alle dosi base (per porzione = totale / dosi). */
export function recipeNutrition(r: Pick<Recipe, "ingredients" | "servings">, index: IngredientIndex = defaultIndex): NutritionResult {
  let total = ZERO;
  let grams = 0;
  let counted = 0;
  const skipped: NutritionResult["skipped"] = [];
  const considered = r.ingredients.filter((i) => !i.optional);
  for (const ing of considered) {
    if (ing.qty === null) { skipped.push({ name: ing.name, reason: "q.b." }); continue; }
    const info = index.get(ing.ref) ?? index.find(ing.name);
    if (!info) { skipped.push({ name: ing.name, reason: "sconosciuto" }); continue; }
    const res = nutrientsOf(ing, index);
    if (!res) { skipped.push({ name: ing.name, reason: "peso non stimabile" }); continue; }
    total = add(total, res.n);
    grams += res.grams;
    counted++;
  }
  const withQty = considered.filter((i) => i.qty !== null).length;
  const servings = Math.max(1, r.servings || 1);
  const perServing = add(ZERO, total, 1 / servings);
  return { total, perServing, coverage: withQty ? counted / withQty : 0, counted, skipped, grams };
}

export const round1 = (v: number) => Math.round(v * 10) / 10;
export const fmtNutrient = (key: keyof Nutrients, v: number): string => {
  if (key === "kcal") return String(Math.round(v));
  return v < 10 ? String(round1(v)).replace(".", ",") : String(Math.round(v));
};

/** Calorie da "250 kcal", "1050 kJ", "250" (schema.org). */
export function parseNutrientString(s: unknown): number | undefined {
  if (s === undefined || s === null) return undefined;
  const m = String(s).replace(",", ".").match(/(\d+(?:\.\d+)?)\s*(kj|kcal|cal|g|mg)?/i);
  if (!m) return undefined;
  let v = parseFloat(m[1]);
  const u = (m[2] ?? "").toLowerCase();
  if (u === "kj") v = v / 4.184;
  if (u === "mg") v = v / 1000;
  return v;
}
