import type { IngredientInfo, Unit } from "../types";

/** Sinonimi di unità (già normalizzati: minuscolo, senza punti finali). Valore = unità + moltiplicatore. */
interface UnitDef { unit: Unit; mult: number; }
const U = (unit: Unit, mult = 1): UnitDef => ({ unit, mult });

const UNIT_WORDS: Record<string, UnitDef> = {
  g: U("g"), gr: U("g"), grammo: U("g"), grammi: U("g"),
  kg: U("kg"), chilo: U("kg"), chili: U("kg"), chilogrammo: U("kg"), chilogrammi: U("kg"), kilo: U("kg"),
  hg: U("g", 100), etto: U("g", 100), etti: U("g", 100), ettogrammo: U("g", 100),
  ml: U("ml"), millilitro: U("ml"), millilitri: U("ml"),
  cl: U("ml", 10), centilitro: U("ml", 10), centilitri: U("ml", 10),
  dl: U("ml", 100), decilitro: U("ml", 100), decilitri: U("ml", 100),
  l: U("l"), lt: U("l"), litro: U("l"), litri: U("l"),
  cucchiaio: U("cucchiaio"), cucchiai: U("cucchiaio"), cucch: U("cucchiaio"), c: U("cucchiaio"),
  tbsp: U("cucchiaio"), tablespoon: U("cucchiaio"), tablespoons: U("cucchiaio"), tbs: U("cucchiaio"),
  cucchiaino: U("cucchiaino"), cucchiaini: U("cucchiaino"),
  tsp: U("cucchiaino"), teaspoon: U("cucchiaino"), teaspoons: U("cucchiaino"),
  pizzico: U("pizzico"), pizzichi: U("pizzico"), pinch: U("pizzico"),
  spicchio: U("spicchio"), spicchi: U("spicchio"), clove: U("spicchio"), cloves: U("spicchio"),
  bustina: U("bustina"), bustine: U("bustina"), bustina_: U("bustina"),
  fetta: U("fetta"), fette: U("fetta"), slice: U("fetta"), slices: U("fetta"),
  foglia: U("foglia"), foglie: U("foglia"), foglioline: U("foglia"), leaf: U("foglia"), leaves: U("foglia"),
  rametto: U("rametto"), rametti: U("rametto"), ramo: U("rametto"), sprig: U("rametto"), sprigs: U("rametto"),
  pz: U("pz"), pezzo: U("pz"), pezzi: U("pz"), unita: U("pz"), n: U("pz"), nr: U("pz"),
  // vaghe ma frequenti nelle ricette italiane → convertite in ml
  bicchiere: U("ml", 150), bicchieri: U("ml", 150), bicchierino: U("ml", 30), bicchierini: U("ml", 30),
  tazzina: U("ml", 50), tazzine: U("ml", 50), tazza: U("ml", 250), tazze: U("ml", 250),
  mestolo: U("ml", 100), mestoli: U("ml", 100),
  // imperiali → metrici
  oz: U("g", 28.35), ounce: U("g", 28.35), ounces: U("g", 28.35),
  lb: U("g", 453.6), lbs: U("g", 453.6), pound: U("g", 453.6), pounds: U("g", 453.6),
  cup: U("ml", 240), cups: U("ml", 240),
  floz: U("ml", 29.6), pint: U("ml", 473), pints: U("ml", 473),
  stick: U("g", 113), sticks: U("g", 113),
};

/** Riconosce un'unità scritta in un testo libero. Restituisce l'unità canonica e il fattore di conversione. */
export function parseUnit(word: string): UnitDef | null {
  const w = word.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\.+$/, "").replace(/\s+/g, "");
  if (w === "c" || w === "n" || w === "nr") return null; // troppo ambigue: le gestisce solo il parser di riga
  return UNIT_WORDS[w] ?? null;
}

export const UNIT_LABEL: Record<Unit, { one: string; many: string; short: string }> = {
  g: { one: "g", many: "g", short: "g" },
  kg: { one: "kg", many: "kg", short: "kg" },
  ml: { one: "ml", many: "ml", short: "ml" },
  l: { one: "l", many: "l", short: "l" },
  cucchiaio: { one: "cucchiaio", many: "cucchiai", short: "cucchiai" },
  cucchiaino: { one: "cucchiaino", many: "cucchiaini", short: "cucchiaini" },
  pizzico: { one: "pizzico", many: "pizzichi", short: "pizzico" },
  spicchio: { one: "spicchio", many: "spicchi", short: "spicchi" },
  bustina: { one: "bustina", many: "bustine", short: "bustine" },
  fetta: { one: "fetta", many: "fette", short: "fette" },
  foglia: { one: "foglia", many: "foglie", short: "foglie" },
  rametto: { one: "rametto", many: "rametti", short: "rametti" },
  pz: { one: "", many: "", short: "pz" },
};

export const unitText = (unit: Unit, qty: number | null): string => {
  const l = UNIT_LABEL[unit];
  return qty !== null && qty > 1.0001 ? l.many : l.one;
};

/** ml in un cucchiaio / cucchiaino */
export const ML_PER_TBSP = 15;
export const ML_PER_TSP = 5;

/**
 * Peso in grammi di una quantità (usa densità e peso del pezzo del dizionario se noti).
 * Restituisce null se non è possibile stimarlo (es. "3 pz" di un ingrediente senza peso medio).
 */
export function toGrams(qty: number | null, unit: Unit, info?: IngredientInfo): number | null {
  if (qty === null) return null;
  const dens = info?.density ?? 1;
  switch (unit) {
    case "g": return qty;
    case "kg": return qty * 1000;
    case "ml": return qty * dens;
    case "l": return qty * 1000 * dens;
    case "cucchiaio": return qty * ML_PER_TBSP * dens;
    case "cucchiaino": return qty * ML_PER_TSP * dens;
    case "pizzico": return qty * 0.4;
    case "spicchio": return qty * (info?.pieceG ?? 4);
    case "bustina": return info?.pieceG ? qty * info.pieceG : null;
    case "fetta": return qty * (info?.pieceG ?? 25);
    case "foglia": return qty * 0.3;
    case "rametto": return qty * 2;
    case "pz": return info?.pieceG ? qty * info.pieceG : null;
  }
}

export const isMass = (u: Unit) => u === "g" || u === "kg";
export const isVolume = (u: Unit) => u === "ml" || u === "l";
export const isSpoon = (u: Unit) => u === "cucchiaio" || u === "cucchiaino";

/** Porta g→kg e ml→l oltre il migliaio e viceversa sotto la soglia, per una lettura naturale. */
export function simplifyUnit(qty: number, unit: Unit): { qty: number; unit: Unit } {
  if (unit === "g" && qty >= 1000) return { qty: qty / 1000, unit: "kg" };
  if (unit === "ml" && qty >= 1000) return { qty: qty / 1000, unit: "l" };
  if (unit === "kg" && qty < 1) return { qty: qty * 1000, unit: "g" };
  if (unit === "l" && qty < 1) return { qty: qty * 1000, unit: "ml" };
  return { qty, unit };
}

/** Converte ogni quantità nella "famiglia" base per confronti: grammi se possibile, altrimenti conteggio. */
export function comparable(
  qty: number | null, unit: Unit, info?: IngredientInfo,
): { kind: "mass"; v: number } | { kind: "count"; v: number } | null {
  if (qty === null) return null;
  const g = toGrams(qty, unit, info);
  if (g !== null) return { kind: "mass", v: g };
  return { kind: "count", v: qty };
}
