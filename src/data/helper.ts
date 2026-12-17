import type { Category, IngredientInfo, IngredientTag, Nutrients, Unit } from "../types";

/** kcal, proteine, carboidrati, zuccheri, grassi, saturi, fibre, sale (tutti per 100 g / 100 ml) */
export type Vals = [number, number, number, number, number, number, number, number];

export interface Opt {
  d?: number;          // densità g/ml
  p?: number;          // grammi di un pezzo
  t?: IngredientTag[]; // tag
  u?: Unit;            // unità di dispensa
}

/** Costruttore compatto di una voce del dizionario. `aliases` separati da "|". */
export const e = (
  id: string,
  name: string,
  aliases: string,
  cat: Category,
  v: Vals,
  o: Opt = {},
): IngredientInfo => {
  const per100: Nutrients = {
    kcal: v[0], protein: v[1], carbs: v[2], sugars: v[3],
    fat: v[4], satFat: v[5], fiber: v[6], salt: v[7],
  };
  const info: IngredientInfo = { id, name, aliases: aliases.split("|"), cat, per100 };
  if (o.d !== undefined) info.density = o.d;
  if (o.p !== undefined) info.pieceG = o.p;
  if (o.t) info.tags = o.t;
  if (o.u) info.stockUnit = o.u;
  return info;
};
