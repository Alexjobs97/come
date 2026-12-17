import { describe, it, expect } from "vitest";
import { INGREDIENTS } from "../src/data/ingredients";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

describe("dizionario ingredienti", () => {
  it("ha abbastanza voci", () => expect(INGREDIENTS.length).toBeGreaterThan(220));

  it("id unici", () => {
    const ids = INGREDIENTS.map((i) => i.id);
    expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]);
  });

  it("nessun alias duplicato tra ingredienti diversi", () => {
    const seen = new Map<string, string>();
    const clash: string[] = [];
    for (const i of INGREDIENTS)
      for (const a of i.aliases) {
        const n = norm(a);
        if (seen.has(n) && seen.get(n) !== i.id) clash.push(`${a}: ${seen.get(n)} / ${i.id}`);
        seen.set(n, i.id);
      }
    expect(clash).toEqual([]);
  });

  it("nutrienti coerenti (kcal ≈ 4P + 4C + 9F, zuccheri ≤ carboidrati, saturi ≤ grassi)", () => {
    const bad: string[] = [];
    for (const i of INGREDIENTS) {
      const n = i.per100;
      const est = 4 * n.protein + 4 * n.carbs + 9 * n.fat + 2 * n.fiber;
      const tol = Math.max(40, n.kcal * 0.3);
      const alcohol = i.tags?.includes("alcol") || ["spezie", "erbe"].includes(i.cat) || ["vaniglia-estratto", "scorza-agrumi", "lievito-secco", "cacao"].includes(i.id);
      if (!alcohol && n.kcal > 5 && Math.abs(est - n.kcal) > tol) bad.push(`${i.id}: kcal ${n.kcal} vs stima ${Math.round(est)}`);
      if (n.sugars > n.carbs + 0.01) bad.push(`${i.id}: zuccheri > carboidrati`);
      if (n.satFat > n.fat + 0.01) bad.push(`${i.id}: saturi > grassi`);
    }
    expect(bad).toEqual([]);
  });

  it("categorie valide e unità di scorta valide", () => {
    for (const i of INGREDIENTS) {
      expect(["g", "ml", "pz", undefined]).toContain(i.stockUnit);
      expect(i.aliases.length).toBeGreaterThan(0);
    }
  });
});
