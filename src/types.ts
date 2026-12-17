// ─────────────────────────────────────────────────────────────────────────────
// Tipi condivisi di tutta l'app. Tutto è in italiano e in sistema metrico.
// ─────────────────────────────────────────────────────────────────────────────

/** Unità ammesse: metriche + cucchiaio/cucchiaino + qualche "unità a conteggio". */
export const UNITS = [
  "g", "kg", "ml", "l",
  "cucchiaio", "cucchiaino", "pizzico",
  "spicchio", "bustina", "fetta", "foglia", "rametto", "pz",
] as const;
export type Unit = (typeof UNITS)[number];

export const MASS_UNITS: Unit[] = ["g", "kg"];
export const VOLUME_UNITS: Unit[] = ["ml", "l"];

export interface Nutrients {
  kcal: number;
  protein: number; // g
  carbs: number;   // g
  sugars: number;  // g
  fat: number;     // g
  satFat: number;  // g
  fiber: number;   // g
  salt: number;    // g
}

export type Category =
  | "carne" | "pesce" | "latticini" | "uova" | "verdura" | "frutta"
  | "legumi" | "cereali" | "panetteria" | "dispensa" | "dolci"
  | "spezie" | "erbe" | "frutta secca" | "bevande" | "altro";

/** Tag "funzionali" dell'ingrediente: servono per ricerche tipo "senza glutine", "no carne". */
export type IngredientTag =
  | "carne" | "pesce" | "latticini" | "uova" | "glutine" | "frutta a guscio"
  | "soia" | "crostacei" | "molluschi" | "alcol" | "maiale" | "miele";

/** Voce del dizionario ingredienti (nutrienti per 100 g o 100 ml, categoria, pesi). */
export interface IngredientInfo {
  id: string;                 // slug stabile, es. "farina-00"
  name: string;               // nome canonico italiano, es. "Farina 00"
  aliases: string[];          // sinonimi/varianti/plurali, minuscoli, es. ["farina", "farina bianca"]
  cat: Category;
  per100: Nutrients;          // sempre per 100 g; i volumi si convertono in grammi con `density`
  density?: number;           // g per ml (solo per liquidi/polveri comuni); 1 ml = density g
  pieceG?: number;            // grammi di UN pezzo/unità "tipico" (1 uovo, 1 cipolla, 1 spicchio...)
  tags?: IngredientTag[];
  /** unità in cui di solito si compra/si tiene in dispensa */
  stockUnit?: Unit;
}

export interface Ingredient {
  id: string;
  name: string;               // come scritto nella ricetta ("pomodori pelati")
  qty: number | null;         // null = q.b.
  unit: Unit;                 // se qty è null l'unità è ignorata
  note?: string;              // "a cubetti", "tritato"
  group?: string;             // sezione, es. "Per la crema"
  optional?: boolean;
  ref?: string;               // id nel dizionario (calcolato; può essere forzato dall'utente)
}

export interface Step {
  id: string;
  text: string;
  timerMin?: number;          // timer esplicito; se assente viene rilevato dal testo
}

export interface Note {
  id: string;
  text: string;
  at: number;                 // timestamp ms
}

export type Difficulty = "facile" | "media" | "difficile";

export interface Recipe {
  id: string;
  title: string;
  description?: string;
  imageId?: string;           // riferimento a una riga "image"
  servings: number;           // dosi base
  servingsLabel?: string;     // "persone" (default), "porzioni", "biscotti"…
  prepMin?: number;
  cookMin?: number;
  totalMin?: number;          // se assente = prep + cook
  difficulty: Difficulty;
  cuisine?: string;           // cucina di origine: "italiana", "giapponese"…
  course?: string;            // tipo di piatto: "primo", "secondo", "dolce"…
  tags: string[];             // altri tag liberi: "pasta", "zuppa", "torta"…
  ingredients: Ingredient[];
  steps: Step[];
  notes: Note[];
  source?: string;
  favorite?: boolean;
  /** valori nutrizionali per porzione dichiarati dalla fonte (se presenti) */
  nutritionSource?: Partial<Nutrients>;
  cookedCount?: number;
  lastCookedAt?: number;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface PantryItem {
  id: string;
  name: string;
  ref?: string;
  /** null = "c'è, ma non so quanto"; 0 = finito */
  qty: number | null;
  unit: Unit;
  expiry?: string;            // YYYY-MM-DD
  minQty?: number;            // sotto questa soglia lo consiglio nella spesa
  updatedAt: number;
  deleted?: boolean;
}

export interface ShoppingItem {
  id: string;
  name: string;
  ref?: string;
  qty: number | null;
  unit: Unit;
  checked: boolean;
  fromRecipes?: string[];     // titoli delle ricette sorgente
  updatedAt: number;
  deleted?: boolean;
}

export interface StoredImage {
  id: string;
  data: string;               // data URL (JPEG compresso)
  updatedAt: number;
  deleted?: boolean;
}

/** Impostazioni sincronizzate (una sola riga). */
export interface Settings {
  id: "settings";
  staples: string[];          // id/nomi sempre disponibili (acqua, sale…): non contano come "mancanti"
  customIngredients: IngredientInfo[];
  geminiKey?: string;         // opzionale: riconoscimento foto frigo/scontrino
  updatedAt: number;
}

export type EntityKind = "recipe" | "pantry" | "shopping" | "image" | "settings";

export type EntityMap = {
  recipe: Recipe;
  pantry: PantryItem;
  shopping: ShoppingItem;
  image: StoredImage;
  settings: Settings;
};
