import { describe, it, expect } from "vitest";
import type { Recipe, Ingredient } from "../src/types";
import { parseQuery, describeQuery, searchRecipes } from "../src/lib/search";
import { parseIngredientLine } from "../src/lib/parser";

const mk = (title: string, ings: string[], extra: Partial<Recipe> = {}): Recipe => ({
  id: title, title, servings: 2, difficulty: "facile", tags: [], steps: [], notes: [],
  createdAt: 0, updatedAt: 0,
  ingredients: ings.map((l) => parseIngredientLine(l)!).filter(Boolean) as Ingredient[],
  ...extra,
});

const R = [
  mk("Pasta e patate", ["320 g pasta mista", "500 g patate", "1 cipolla", "50 g pancetta"], { tags: ["pasta"], course: "primo", cuisine: "italiana" }),
  mk("Riso e patate al forno", ["300 g riso", "600 g patate", "q.b. olio"], { course: "primo", totalMin: 25 }),
  mk("Gnocchi al pesto", ["500 g gnocchi", "100 g pesto"], { course: "primo" }),
  mk("Torta di mele", ["3 mele", "200 g farina", "2 uova", "100 g burro"], { course: "dolce", totalMin: 60 }),
  mk("Insalata di riso", ["200 g riso", "100 g tonno in scatola", "1 pomodoro"], { totalMin: 20 }),
  mk("Frittata di patate", ["4 uova", "400 g patate"], { totalMin: 25 }),
];
const t = (q: string) => searchRecipes(R, q).map((r) => r.title).sort();

describe("parseQuery", () => {
  it("descrive l'esempio dell'utente", () => {
    expect(describeQuery(parseQuery("pasta o riso, patate, no carne"))).toBe("(pasta O riso) E patate E NON carne");
  });
  it("parentesi e operatori espliciti", () => {
    expect(describeQuery(parseQuery("(riso OR pasta) AND patate NOT carne"))).toBe("(riso O pasta) E patate E NON carne");
    expect(describeQuery(parseQuery("-uova patate"))).toBe("NON uova patate");
  });
});

describe("searchRecipes", () => {
  it("nome", () => expect(t("torta")).toEqual(["Torta di mele"]));
  it("singolare/plurale e parziale", () => {
    expect(t("patata")).toHaveLength(4); // include gli gnocchi (di patate)
    expect(t("pata")).toHaveLength(4); // prefisso
    expect(t("tate")).toHaveLength(0); // a metà parola: no
    expect(t("gnocc")).toEqual(["Gnocchi al pesto"]);
  });
  it("(pasta OR riso) AND patate NOT carne", () => {
    expect(t("pasta o riso, patate, no carne")).toEqual(["Riso e patate al forno"]);
    expect(t("pasta o riso, patate")).toEqual(["Pasta e patate", "Riso e patate al forno"]);
  });
  it("NOT usa i tag degli ingredienti (carne, glutine, latticini, uova)", () => {
    expect(t("patate senza uova")).toEqual(["Gnocchi al pesto", "Pasta e patate", "Riso e patate al forno"]);
    expect(t("primo senza glutine")).toEqual(["Riso e patate al forno"]);
    expect(t("dolce senza latticini")).toEqual([]);
  });
  it("ingrediente tramite sinonimo del dizionario", () => {
    expect(t("pasta")).toContain("Pasta e patate");
    expect(t("spaghetti")).toEqual([]);
  });
  it("tag derivati: veloce, vegetariano", () => {
    expect(t("veloce")).toEqual(["Frittata di patate", "Insalata di riso", "Riso e patate al forno"]);
    expect(t("vegetariano riso")).toEqual(["Riso e patate al forno"]);
  });
  it("termini di più parole", () => {
    expect(t("tonno in scatola")).toEqual(["Insalata di riso"]);
  });
  it("query vuota → tutte", () => expect(searchRecipes(R, "  ")).toHaveLength(R.length));
});
