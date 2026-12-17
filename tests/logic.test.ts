import { describe, it, expect } from "vitest";
import type { Recipe, Ingredient, PantryItem, ShoppingItem } from "../src/types";
import { parseIngredientLine } from "../src/lib/parser";
import { scaleIngredient, formatQuantity, factorFromAvailable, fractionString, roundForKitchen } from "../src/lib/quantity";
import { recipeNutrition } from "../src/lib/nutrition";
import { matchRecipe, suggestRecipes, consumeForRecipe, restockCandidates } from "../src/lib/pantry";
import { addRecipeToList, addManualItem, restockSuggestions, groupByAisle } from "../src/lib/shopping";
import { recipeToText } from "../src/lib/share";

const ing = (l: string) => parseIngredientLine(l)!;
const mk = (title: string, lines: string[], servings = 4): Recipe => ({
  id: title, title, servings, difficulty: "facile", tags: [], steps: [{ id: "s1", text: "Cuoci." }], notes: [],
  createdAt: 0, updatedAt: 0, ingredients: lines.map(ing),
});
const pan = (name: string, qty: number | null, unit: PantryItem["unit"] = "g", extra: Partial<PantryItem> = {}): PantryItem =>
  ({ id: name, name, qty, unit, updatedAt: 0, ...extra });

describe("dosi interattive", () => {
  const farina = ing("150 g farina 00");
  it("raddoppia", () => expect(scaleIngredient(farina, 2)).toEqual({ qty: 300, unit: "g" }));
  it("ingrediente limitante: ho solo 100 g di farina invece di 150", () => {
    const f = factorFromAvailable(farina, 100)!;
    expect(f).toBeCloseTo(2 / 3);
    const uova = ing("3 uova");
    const sc = scaleIngredient(uova, f, true);
    expect(sc.qty).toBeCloseTo(2);
    expect(scaleIngredient(ing("300 g zucchero"), f, true).qty).toBeCloseTo(200);
  });
  it("passa a kg/l oltre 1000", () => {
    expect(scaleIngredient(ing("600 g patate"), 2)).toEqual({ qty: 1.2, unit: "kg" });
    expect(scaleIngredient(ing("0,5 l latte"), 3)).toEqual({ qty: 1.5, unit: "l" });
  });
  it("q.b. resta q.b.", () => expect(scaleIngredient(ing("sale q.b."), 5).qty).toBeNull());
  it("formattazione italiana", () => {
    expect(formatQuantity(250, "g")).toBe("250 g");
    expect(formatQuantity(1.5, "cucchiaio")).toBe("1½ cucchiai");
    expect(formatQuantity(1, "cucchiaino")).toBe("1 cucchiaino");
    expect(formatQuantity(null, "g")).toBe("q.b.");
    expect(formatQuantity(2, "pz")).toBe("2");
    expect(formatQuantity(0.5, "pz")).toBe("½");
    expect(fractionString(2.25)).toBe("2¼");
  });
  it("arrotondamenti da cucina", () => {
    expect(roundForKitchen(187.5, "g")).toBe(190);
    expect(roundForKitchen(2.3, "g")).toBe(2.5);
    expect(roundForKitchen(0.9, "cucchiaio")).toBe(1);
  });
});

describe("nutrizione", () => {
  it("calcola per porzione", () => {
    const r = mk("Test", ["200 g farina 00", "100 g zucchero", "2 uova", "100 g burro"], 4);
    const n = recipeNutrition(r);
    // farina 680 + zucchero 390 + uova 2*55g*1.4=154 + burro 740 ≈ 1964
    expect(n.total.kcal).toBeGreaterThan(1900);
    expect(n.total.kcal).toBeLessThan(2050);
    expect(n.perServing.kcal).toBeCloseTo(n.total.kcal / 4);
    expect(n.coverage).toBe(1);
  });
  it("usa densità per cucchiai e ml", () => {
    const n = recipeNutrition(mk("Olio", ["2 cucchiai olio extravergine", "100 ml latte"], 1));
    // 30 ml * 0.91 g * 9 kcal ≈ 246 ; latte 103 g * .64 ≈ 66
    expect(n.total.kcal).toBeGreaterThan(280);
    expect(n.total.kcal).toBeLessThan(340);
  });
  it("segnala ingredienti sconosciuti e q.b.", () => {
    const n = recipeNutrition(mk("X", ["100 g farina", "100 g xyzzy", "sale q.b."]));
    expect(n.skipped.map((s) => s.reason).sort()).toEqual(["q.b.", "sconosciuto"]);
    expect(n.coverage).toBe(0.5);
  });
});

describe("dispensa e consigli", () => {
  const carbonara = mk("Carbonara", ["320 g spaghetti", "150 g guanciale", "4 uova", "50 g pecorino", "pepe q.b.", "sale q.b."]);
  const insalata = mk("Insalata", ["200 g rucola", "100 g parmigiano", "2 pomodori"]);
  it("riconosce disponibile / parziale / mancante", () => {
    const p = [pan("pasta", 500), pan("guanciale", 100), pan("uova", 6, "pz")];
    const m = matchRecipe(carbonara, p);
    const st = Object.fromEntries(m.checks.map((c) => [c.ing.name, c.status]));
    expect(st["spaghetti"]).toBe("ok");
    expect(st["guanciale"]).toBe("partial");
    expect(st["uova"]).toBe("ok");
    expect(st["pecorino"]).toBe("missing");
    expect(m.checks.find((c) => c.ing.name === "pepe")!.staple).toBe(true);
    expect(m.missing.map((c) => c.ing.name).sort()).toEqual(["guanciale", "pecorino"]);
    expect(m.checks.find((c) => c.ing.name === "guanciale")!.missingQty).toBeCloseTo(50);
  });
  it("tuorli e albumi si prendono dalle uova in dispensa", () => {
    const r = mk("Crema", ["4 tuorli", "2 albumi"]);
    const m = matchRecipe(r, [pan("uova", 6, "pz")]);
    expect(m.checks.every((c) => c.status === "ok" || c.status === "partial")).toBe(true);
    expect(m.checks.find((c) => c.ing.name === "tuorli")!.status).toBe("ok");
  });
  it("quantità ignota in dispensa = ce n'è", () => {
    const m = matchRecipe(carbonara, [pan("pasta", null)]);
    expect(m.checks.find((c) => c.ing.name === "spaghetti")!.status).toBe("ok");
  });
  it("suggerisce prima le ricette complete", () => {
    const p = [pan("rucola", 300), pan("parmigiano", 200), pan("pomodori", 3, "pz"), pan("pasta", 400)];
    const s = suggestRecipes([carbonara, insalata], p);
    expect(s[0].recipe.title).toBe("Insalata");
    expect(s[0].missingCount).toBe(0);
  });
  it("dispensa vuota → nessun consiglio", () => expect(suggestRecipes([carbonara], [])).toEqual([]));
  it("consuma gli ingredienti dopo aver cucinato", () => {
    const p = [pan("pasta", 500, "g", { minQty: 200 }), pan("guanciale", 150), pan("uova", 4, "pz")];
    const r = consumeForRecipe(carbonara, 1, p);
    const by = Object.fromEntries(r.updated.map((x) => [x.name, x.qty]));
    expect(by["pasta"]).toBe(180);
    expect(by["guanciale"]).toBe(0);
    expect(by["uova"]).toBe(0);
    expect(r.finished.map((x) => x.name).sort()).toEqual(["guanciale", "uova"]);
    expect(r.low.map((x) => x.name)).toEqual(["pasta"]);
  });
  it("candidati al riacquisto", () => {
    expect(restockCandidates([pan("a", 0), pan("b", 5, "g", { minQty: 10 }), pan("c", 50)]).map((x) => x.name)).toEqual(["a", "b"]);
  });
});

describe("lista della spesa", () => {
  const carbonara = mk("Carbonara", ["320 g spaghetti", "150 g guanciale", "4 uova", "sale q.b."]);
  const amatri = mk("Amatriciana", ["400 g spaghetti", "150 g guanciale", "400 g pelati"]);
  it("aggiunge ingredienti e somma i duplicati tra ricette", () => {
    let r = addRecipeToList([], carbonara);
    expect(r.list.map((x) => x.name)).toEqual(["spaghetti", "guanciale", "uova"]); // niente "sale q.b."
    r = addRecipeToList(r.list, amatri);
    const sp = r.list.find((x) => x.name === "spaghetti")!;
    expect(sp.qty).toBe(720);
    expect(sp.fromRecipes).toEqual(["Carbonara", "Amatriciana"]);
    expect(r.list.find((x) => x.name === "guanciale")!.qty).toBe(300);
  });
  it("scala con le porzioni e salta ciò che hai già", () => {
    const r = addRecipeToList([], carbonara, { factor: 2, skipPantry: true, pantry: [pan("pasta", 1000), pan("guanciale", 100)] });
    expect(r.list.map((x) => x.name)).toEqual(["guanciale", "uova"]);
    expect(r.list.find((x) => x.name === "guanciale")!.qty).toBeCloseTo(200);
    expect(r.list.find((x) => x.name === "uova")!.qty).toBe(8);
  });
  it("voce manuale si somma a quella esistente", () => {
    let l = addManualItem([], "latte", 1, "l").list;
    l = addManualItem(l, "latte intero", 500, "ml").list;
    expect(l).toHaveLength(1);
    expect(l[0].qty).toBe(1500);
    expect(l[0].unit).toBe("ml");
  });
  it("suggerisce di ricomprare quello che è finito e non è già in lista", () => {
    const p = [pan("burro", 0), pan("latte", 0), pan("farina", 500)];
    const list: ShoppingItem[] = addManualItem([], "latte", 1, "l").list;
    expect(restockSuggestions(p, list).map((x) => x.name)).toEqual(["burro"]);
  });
  it("raggruppa per reparto", () => {
    const l = addRecipeToList([], carbonara).list;
    const g = groupByAisle(l).map((x) => x.cat);
    expect(g).toEqual(["carne", "uova", "cereali"]); // ordine supermercato: carne, uova, pasta
  });
});

describe("condivisione", () => {
  it("markdown con dosi scalate", () => {
    const r = mk("Pancake", ["200 g farina", "2 uova", "sale q.b."], 2);
    const t = recipeToText(r, { servings: 4 });
    expect(t).toContain("# Pancake");
    expect(t).toContain("- 400 g farina");
    expect(t).toContain("- 4 uova");
    expect(t).toContain("- q.b. sale");
    expect(t).toContain("1. Cuoci.");
    expect(t).toContain("4 persone");
  });
});
