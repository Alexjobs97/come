import type { IngredientInfo } from "../types";
import { INGREDIENTS } from "../data/ingredients";
import { norm, stem, words } from "./text";

/**
 * Indice del dizionario ingredienti: da un testo libero ("pomodori pelati a pezzetti")
 * trova la voce giusta cercando la sequenza di parole più lunga che coincide con un alias.
 */
export class IngredientIndex {
  private byId = new Map<string, IngredientInfo>();
  private exact = new Map<string, string>();   // alias normalizzato → id
  private stemmed = new Map<string, string>(); // alias con stem → id
  readonly all: IngredientInfo[];

  constructor(extra: IngredientInfo[] = []) {
    // le voci personalizzate vincono su quelle integrate
    this.all = [...extra, ...INGREDIENTS.filter((i) => !extra.some((x) => x.id === i.id))];
    for (const info of this.all) {
      this.byId.set(info.id, info);
      for (const alias of [info.name, ...info.aliases]) {
        const w = words(alias);
        if (!w.length) continue;
        const k = w.join(" ");
        const ks = w.map(stem).join(" ");
        if (!this.exact.has(k)) this.exact.set(k, info.id);
        if (!this.stemmed.has(ks)) this.stemmed.set(ks, info.id);
      }
    }
  }

  get(id: string | undefined): IngredientInfo | undefined {
    return id ? this.byId.get(id) : undefined;
  }

  /** Cerca la voce di dizionario per un nome libero. */
  find(name: string): IngredientInfo | undefined {
    const w = words(name);
    if (!w.length) return undefined;
    for (let len = Math.min(w.length, 6); len >= 1; len--) {
      for (let start = 0; start + len <= w.length; start++) {
        const seq = w.slice(start, start + len);
        const id = this.exact.get(seq.join(" ")) ?? this.stemmed.get(seq.map(stem).join(" "));
        if (id) return this.byId.get(id);
      }
    }
    return undefined;
  }

  /** Suggerimenti per l'autocompletamento (nome o alias che inizia/contiene il testo). */
  suggest(text: string, limit = 8): IngredientInfo[] {
    const t = norm(text);
    if (t.length < 2) return [];
    const starts: IngredientInfo[] = [];
    const contains: IngredientInfo[] = [];
    for (const i of this.all) {
      const names = [i.name, ...i.aliases].map(norm);
      if (names.some((n) => n.startsWith(t))) starts.push(i);
      else if (names.some((n) => n.includes(t))) contains.push(i);
    }
    return [...starts, ...contains].slice(0, limit);
  }
}

export const defaultIndex = new IngredientIndex();

export const CATEGORY_LABEL: Record<string, string> = {
  carne: "Carne e salumi",
  pesce: "Pesce",
  latticini: "Latticini e formaggi",
  uova: "Uova",
  verdura: "Verdura",
  frutta: "Frutta",
  legumi: "Legumi e tofu",
  cereali: "Pasta, riso e farine",
  panetteria: "Pane e basi",
  dispensa: "Dispensa e condimenti",
  dolci: "Dolci e zuccheri",
  spezie: "Spezie",
  erbe: "Erbe aromatiche",
  "frutta secca": "Frutta secca e semi",
  bevande: "Bevande",
  altro: "Altro",
};

export const CATEGORY_EMOJI: Record<string, string> = {
  carne: "🥩", pesce: "🐟", latticini: "🧀", uova: "🥚", verdura: "🥦", frutta: "🍎",
  legumi: "🫘", cereali: "🍝", panetteria: "🍞", dispensa: "🫒", dolci: "🍫", spezie: "🌶️",
  erbe: "🌿", "frutta secca": "🥜", bevande: "🥤", altro: "🛒",
};

/** Ordine dei reparti nella lista della spesa (percorso tipico del supermercato). */
export const AISLE_ORDER = [
  "verdura", "frutta", "erbe", "panetteria", "carne", "pesce", "latticini", "uova",
  "cereali", "legumi", "dispensa", "spezie", "dolci", "frutta secca", "bevande", "altro",
];
