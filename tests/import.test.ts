import { describe, it, expect } from "vitest";
import { extractRecipeFromHtml, decodeEntities } from "../src/lib/importer";
import { parseReceiptText } from "../src/lib/receipt";

const ld = (o: unknown) => `<html><head><title>x</title><script type="application/ld+json">${JSON.stringify(o)}</script></head><body></body></html>`;

describe("import da JSON-LD", () => {
  const recipe = {
    "@context": "https://schema.org", "@type": "Recipe", name: "Tiramis&ugrave; classico",
    recipeYield: ["6", "6 porzioni"], prepTime: "PT30M", cookTime: "PT0M", totalTime: "PT4H30M",
    image: { "@type": "ImageObject", url: "https://x.it/a.jpg" },
    recipeCuisine: "Italiana", recipeCategory: "Dolci", keywords: "caff&egrave;, mascarpone, dolce al cucchiaio",
    recipeIngredient: ["500 g di mascarpone", "4 uova", "100 g di zucchero", "2 tazzine di caff&egrave;", "cacao amaro q.b."],
    recipeInstructions: [{ "@type": "HowToStep", text: "Montare i tuorli con lo zucchero." }, { "@type": "HowToSection", name: "x", itemListElement: [{ "@type": "HowToStep", text: "Unire il mascarpone." }] }],
    nutrition: { "@type": "NutritionInformation", calories: "420 kcal", fatContent: "28 g", sodiumContent: "80 mg" },
  };
  it("mappa tutti i campi", () => {
    const r = extractRecipeFromHtml(ld(recipe), "https://x.it/r");
    expect(r.method).toBe("jsonld");
    expect(r.title).toBe("Tiramisù classico");
    expect(r.servings).toBe(6);
    expect(r.prepMin).toBe(30);
    expect(r.totalMin).toBe(270);
    expect(r.ingredients).toHaveLength(5);
    expect(r.ingredients[0]).toMatchObject({ qty: 500, unit: "g", ref: "mascarpone" });
    expect(r.ingredients[3]).toMatchObject({ qty: 100, unit: "ml" });
    expect(r.steps.map((s) => s.text)).toEqual(["Montare i tuorli con lo zucchero.", "Unire il mascarpone."]);
    expect(r.course).toBe("dolce");
    expect(r.cuisine).toBe("italiana");
    expect(r.keywords).toContain("caffè");
    expect(r.nutritionSource?.kcal).toBe(420);
    expect(r.nutritionSource?.salt).toBeCloseTo(0.2);
    expect(r.imageUrl).toBe("https://x.it/a.jpg");
    expect(r.source).toBe("https://x.it/r");
  });
  it("trova la ricetta dentro @graph", () => {
    const r = extractRecipeFromHtml(ld({ "@graph": [{ "@type": "WebSite" }, recipe] }));
    expect(r.title).toContain("Tiramis");
  });
  it("istruzioni come unica stringa con <br>", () => {
    const r = extractRecipeFromHtml(ld({ ...recipe, recipeInstructions: "Primo passo.<br>Secondo passo.<br/>Terzo." }));
    expect(r.steps).toHaveLength(3);
  });
  it("fallback sul testo della pagina", () => {
    const html = `<html><head><title>Torta | Sito</title></head><body><nav>menu</nav><h1>Torta di mele</h1><h2>Ingredienti</h2><ul><li>3 mele</li><li>200 g farina</li><li>150 g zucchero</li></ul><h2>Preparazione</h2><p>Sbucciare le mele. Mescolare tutto.</p></body></html>`;
    const r = extractRecipeFromHtml(html);
    expect(r.method).toBe("testo");
    expect(r.title).toBe("Torta di mele");
    expect(r.ingredients).toHaveLength(3);
    expect(r.steps.length).toBeGreaterThan(0);
  });
  it("entità HTML", () => expect(decodeEntities("caff&egrave; &amp; latte &#176;")).toBe("caffè & latte °"));
});

describe("scontrino", () => {
  const txt = `SUPERMERCATO ROSSI
VIA ROMA 12 - TEL 0123456
PASTA BARILLA 500G      1,29 A
LATTE UHT PS 1L         1,09 A
POMODORI PELATI 400G    0,89 A
2 x YOGURT BIANCO       1,80
UOVA FRESCHE 6PZ        2,49
BANANE                  1,45
TOTALE EURO            11,12
CONTANTI               20,00
RESTO                   8,88`;
  const items = parseReceiptText(txt);
  it("ignora intestazione e totali", () => expect(items.map((i) => i.raw.split(/\s{2,}/)[0])).not.toContain("TOTALE EURO"));
  it("riconosce prodotti, formati e quantità", () => {
    const by = (ref: string) => items.find((i) => i.ref === ref)!;
    expect(by("pasta-secca")).toMatchObject({ qty: 500, unit: "g" });
    expect(by("latte")).toMatchObject({ qty: 1, unit: "l" });
    expect(by("pelati")).toMatchObject({ qty: 400, unit: "g" });
    expect(by("uova")).toMatchObject({ qty: 6, unit: "pz" });
    expect(by("yogurt")).toBeTruthy();
    expect(by("banana")).toBeTruthy();
  });
});
