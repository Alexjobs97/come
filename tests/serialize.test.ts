import { describe, it, expect } from "vitest";
import { parseIngredientBlock } from "../src/lib/parser";
import { ingredientsToText, textToSteps, stepsToText } from "../src/lib/serialize";

const key = (l: ReturnType<typeof parseIngredientBlock>) => l.map((i) => [i.name, i.qty, i.unit, i.note ?? null, i.group ?? null, !!i.optional]);

describe("serializzazione ingredienti e passaggi", () => {
  const src = `250 g farina 00
3 uova
1/2 cucchiaino di sale
2-3 spicchi d'aglio
cipolla, tritata finemente
olio extravergine q.b.
200 g cipolle (circa 2), a fette
basilico, facoltativo

Per la crema:
500 ml latte
1 cucchiaio e mezzo di zucchero`;
  it("scrivi → leggi → scrivi è stabile", () => {
    const a = parseIngredientBlock(src);
    const txt = ingredientsToText(a);
    const b = parseIngredientBlock(txt);
    expect(key(b)).toEqual(key(a));
    expect(ingredientsToText(b)).toBe(txt);
  });
  it("conserva i gruppi", () => {
    const a = parseIngredientBlock(src);
    expect(a.find((i) => i.name === "latte")!.group).toBe("Per la crema");
  });
  it("passaggi: mantiene gli id se il testo non cambia", () => {
    const s1 = textToSteps("Primo.\n\nSecondo.");
    const s2 = textToSteps(stepsToText(s1) + "\n\nTerzo.", s1);
    expect(s2.map((s) => s.id).slice(0, 2)).toEqual(s1.map((s) => s.id));
    expect(s2).toHaveLength(3);
  });
  it("passaggi numerati", () => expect(textToSteps("1. Taglia.\n\n2. Cuoci.").map((s) => s.text)).toEqual(["Taglia.", "Cuoci."]));
});
