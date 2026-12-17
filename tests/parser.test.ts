import { describe, it, expect } from "vitest";
import { parseIngredientLine as p, parseDuration, detectTimers, parseRecipeText } from "../src/lib/parser";

const q = (s: string) => { const i = p(s)!; return [i.qty, i.unit, i.name]; };

describe("parseIngredientLine", () => {
  it("quantità + unità + nome", () => {
    expect(q("250 g di farina 00")).toEqual([250, "g", "farina 00"]);
    expect(q("250g farina")).toEqual([250, "g", "farina"]);
    expect(q("1 kg patate")).toEqual([1, "kg", "patate"]);
    expect(q("100 ml di latte")).toEqual([100, "ml", "latte"]);
    expect(q("0,5 l di brodo")).toEqual([0.5, "l", "brodo"]);
  });
  it("conteggi e frazioni", () => {
    expect(q("2 uova")).toEqual([2, "pz", "uova"]);
    expect(q("½ limone")).toEqual([0.5, "pz", "limone"]);
    expect(q("1/2 cucchiaino di sale")).toEqual([0.5, "cucchiaino", "sale"]);
    expect(q("1 1/2 cucchiai di olio")).toEqual([1.5, "cucchiaio", "olio"]);
    expect(q("2-3 spicchi d'aglio")).toEqual([2.5, "spicchio", "aglio"]);
    expect(q("mezzo bicchiere di vino bianco")).toEqual([75, "ml", "vino bianco"]);
    expect(q("un pizzico di sale")).toEqual([1, "pizzico", "sale"]);
    expect(q("due uova")).toEqual([2, "pz", "uova"]);
  });
  it("q.b.", () => {
    expect(p("sale q.b.")!.qty).toBeNull();
    expect(p("q.b. olio extravergine d'oliva")!.qty).toBeNull();
    expect(p("pepe qb")!.qty).toBeNull();
    expect(p("prezzemolo")!.qty).toBeNull();
    expect(p("un po' di prezzemolo")!.qty).toBeNull();
  });
  it("note e parentesi", () => {
    const i = p("200 g di cipolle (circa 2), tagliate a fette")!;
    expect(i.qty).toBe(200);
    expect(i.name).toBe("cipolle");
    expect(i.note).toContain("tagliate");
  });
  it("quantità in coda", () => {
    expect(q("farina 00 250 g")).toEqual([250, "g", "farina 00"]);
  });
  it("unità imperiali → metriche", () => {
    expect(q("2 tbsp olive oil")).toEqual([2, "cucchiaio", "olive oil"]);
    expect(q("1 tsp salt")).toEqual([1, "cucchiaino", "salt"]);
    expect(q("1 lb potatoes")[0]).toBeCloseTo(453.6, 0);
    expect(q("8 oz pasta")[1]).toBe("g");
    expect(q("1 cup latte")).toEqual([240, "ml", "latte"]);
    expect(q("1 cup farina")).toEqual([130, "g", "farina"]);
  });
  it("riconosce l'ingrediente del dizionario", () => {
    expect(p("400 g pomodori pelati")!.ref).toBe("pelati");
    expect(p("2 uova")!.ref).toBe("uova");
    expect(p("200 g spaghetti")!.ref).toBe("pasta-secca");
    expect(p("1 noce di burro")!.qty).toBe(20);
  });
});

describe("durate e timer", () => {
  it("parseDuration", () => {
    expect(parseDuration("PT1H30M")).toBe(90);
    expect(parseDuration("PT45M")).toBe(45);
    expect(parseDuration("1 ora e 30 minuti")).toBe(90);
    expect(parseDuration("1h 15")).toBe(75);
    expect(parseDuration("20 minuti")).toBe(20);
    expect(parseDuration("mezz'ora")).toBe(30);
    expect(parseDuration("2 ore")).toBe(120);
    expect(parseDuration("45'")).toBe(45);
  });
  it("detectTimers", () => {
    expect(detectTimers("Cuocere per 10 minuti a fuoco basso")[0].minutes).toBe(10);
    expect(detectTimers("Cuocere per 20-25 minuti")[0].minutes).toBe(20);
    expect(detectTimers("Lasciare riposare 1 ora e mezza")[0].minutes).toBe(90);
    expect(detectTimers("Mescolare bene.")).toEqual([]);
    expect(detectTimers("Forno a 180 gradi per 30 min")[0].minutes).toBe(30);
  });
});

describe("parseRecipeText", () => {
  const txt = `Spaghetti alla carbonara
Dosi per 4 persone
Preparazione: 10 minuti
Cottura: 15 minuti

Ingredienti
320 g di spaghetti
150 g di guanciale
4 tuorli
1 uovo intero
50 g di pecorino romano
pepe nero q.b.

Preparazione
1. Rosolare il guanciale in padella per 5 minuti.
2. Cuocere la pasta in acqua salata.
3. Mescolare uova e pecorino, unire alla pasta fuori dal fuoco.

Note
Non usare la panna.`;
  it("estrae titolo, dosi, tempi, ingredienti, passaggi e note", () => {
    const r = parseRecipeText(txt);
    expect(r.title).toBe("Spaghetti alla carbonara");
    expect(r.servings).toBe(4);
    expect(r.prepMin).toBe(10);
    expect(r.cookMin).toBe(15);
    expect(r.ingredients).toHaveLength(6);
    expect(r.ingredients[0].qty).toBe(320);
    expect(r.steps).toHaveLength(3);
    expect(r.notes[0]).toContain("panna");
  });
  it("funziona senza intestazioni", () => {
    const r = parseRecipeText("Torta di mele\n200 g farina\n3 uova\n150 g zucchero\n\nMescolare tutto e infornare a 180 gradi per 40 minuti.");
    expect(r.ingredients.length).toBe(3);
    expect(r.steps.length).toBe(1);
  });
});
