import type { Ingredient, Unit } from "../types";
import { isSpoon, simplifyUnit } from "./units";

const FRACTIONS: Array<[number, string]> = [
  [1 / 8, "⅛"], [1 / 4, "¼"], [1 / 3, "⅓"], [3 / 8, "⅜"], [1 / 2, "½"],
  [5 / 8, "⅝"], [2 / 3, "⅔"], [3 / 4, "¾"], [7 / 8, "⅞"],
];

/** Scrive un numero con frazioni unicode quando sono vicine (1.5 → "1½", 0.25 → "¼"). */
export function fractionString(v: number): string {
  if (!isFinite(v)) return "";
  const whole = Math.floor(v + 1e-9);
  const frac = v - whole;
  if (frac < 0.06) return String(whole);
  if (frac > 0.94) return String(whole + 1);
  for (const [f, s] of FRACTIONS) if (Math.abs(frac - f) < 0.045) return whole ? `${whole}${s}` : s;
  return String(Math.round(v * 10) / 10).replace(".", ",");
}

const trimNum = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");

/**
 * Arrotonda una quantità scalata a un valore "da cucina".
 * g/ml: passi crescenti (0,5 → 1 → 5 → 10); cucchiai: quarti; pezzi: mezzi.
 */
export function roundForKitchen(qty: number, unit: Unit): number {
  if (unit === "g" || unit === "ml") {
    if (qty < 5) return Math.round(qty * 2) / 2;
    if (qty < 30) return Math.round(qty);
    if (qty < 300) return Math.round(qty / 5) * 5;
    return Math.round(qty / 10) * 10;
  }
  if (unit === "kg" || unit === "l") return Math.round(qty * 20) / 20;
  if (isSpoon(unit)) return Math.max(0.25, Math.round(qty * 4) / 4);
  if (unit === "pizzico") return Math.max(1, Math.round(qty));
  return Math.max(0.5, Math.round(qty * 2) / 2);
}

export interface ShownQty { qty: number | null; unit: Unit; text: string; unitLabelQty: number | null; }

/** Quantità di un ingrediente per un dato fattore di scala. `exact` evita l'arrotondamento (ingrediente limitante). */
export function scaleIngredient(ing: Ingredient, factor: number, exact = false): { qty: number | null; unit: Unit } {
  if (ing.qty === null) return { qty: null, unit: ing.unit };
  let q = ing.qty * factor;
  if (!exact && Math.abs(factor - 1) > 1e-9) q = roundForKitchen(q, ing.unit);
  const s = simplifyUnit(q, ing.unit);
  return s;
}

/** Testo quantità + unità: "250 g", "1½ cucchiai", "2", "q.b.". */
export function formatQuantity(qty: number | null, unit: Unit): string {
  if (qty === null) return "q.b.";
  const useFraction = isSpoon(unit) || unit === "pz" || unit === "spicchio" || unit === "fetta" || unit === "bustina" || unit === "foglia" || unit === "rametto" || unit === "pizzico";
  const num = useFraction ? fractionString(qty) : trimNum(qty);
  const labels: Record<string, [string, string]> = {
    g: ["g", "g"], kg: ["kg", "kg"], ml: ["ml", "ml"], l: ["l", "l"],
    cucchiaio: ["cucchiaio", "cucchiai"], cucchiaino: ["cucchiaino", "cucchiaini"],
    pizzico: ["pizzico", "pizzichi"], spicchio: ["spicchio", "spicchi"], bustina: ["bustina", "bustine"],
    fetta: ["fetta", "fette"], foglia: ["foglia", "foglie"], rametto: ["rametto", "rametti"], pz: ["", ""],
  };
  const [one, many] = labels[unit] ?? ["", ""];
  const label = qty > 1.0001 ? many : one;
  const compact = unit === "g" || unit === "kg" || unit === "ml" || unit === "l";
  if (!label) return num;
  return compact ? `${num} ${label}` : `${num} ${label}`;
}

/** Fattore di scala dato un ingrediente limitante: "ho solo X di questo ingrediente". */
export function factorFromAvailable(ing: Ingredient, available: number): number | null {
  if (ing.qty === null || ing.qty <= 0 || !(available > 0)) return null;
  return available / ing.qty;
}

/** Quantità nell'unità originale dell'ingrediente, partendo da quella mostrata (che può essere kg/l semplificati). */
export function toIngredientUnit(shownQty: number, shownUnit: Unit, ing: Ingredient): number {
  if (shownUnit === ing.unit) return shownQty;
  if (shownUnit === "kg" && ing.unit === "g") return shownQty * 1000;
  if (shownUnit === "g" && ing.unit === "kg") return shownQty / 1000;
  if (shownUnit === "l" && ing.unit === "ml") return shownQty * 1000;
  if (shownUnit === "ml" && ing.unit === "l") return shownQty / 1000;
  return shownQty;
}
