import { useMemo, useState } from "react";
import type { Recipe } from "../types";
import type { IngredientIndex } from "../lib/ingredients";
import { NUTRIENT_LABEL, fmtNutrient, recipeNutrition } from "../lib/nutrition";
import type { Nutrients } from "../types";

const ORDER: Array<keyof Nutrients> = ["fat", "satFat", "carbs", "sugars", "fiber", "protein", "salt"];
const SUB = new Set<keyof Nutrients>(["satFat", "sugars"]);

export function NutritionPanel({ recipe, index }: { recipe: Recipe; index: IngredientIndex }) {
  const n = useMemo(() => recipeNutrition(recipe, index), [recipe, index]);
  const [mode, setMode] = useState<"porzione" | "100g">("porzione");
  const [details, setDetails] = useState(false);

  const declared = recipe.nutritionSource;
  const weak = n.coverage < 0.7 && declared?.kcal;
  const base: Nutrients = weak ? ({ ...n.perServing, ...declared } as Nutrients) : n.perServing;
  const per100 = n.grams > 0 && !weak ? n.grams : 0;
  const shown: Nutrients = mode === "100g" && per100
    ? (Object.fromEntries(Object.entries(n.total).map(([k, v]) => [k, (v / per100) * 100])) as unknown as Nutrients)
    : base;

  // quota delle calorie: proteine 4, carboidrati 4, grassi 9
  const p = shown.protein * 4, c = shown.carbs * 4, f = shown.fat * 9;
  const sum = p + c + f || 1;
  const segs = [
    { k: "Carboidrati", v: c / sum, cls: "bg-lemon" },
    { k: "Grassi", v: f / sum, cls: "bg-tomato" },
    { k: "Proteine", v: p / sum, cls: "bg-basil" },
  ];

  if (!n.counted && !declared?.kcal) {
    return <p className="rounded-2xl bg-ink/[.06] p-4 text-sm text-muted">Non riesco a calcolare i valori: gli ingredienti non hanno quantità riconoscibili o non sono nel dizionario.</p>;
  }

  return (
    <div>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <div className="font-display text-6xl font-extrabold leading-none tabular-nums">{fmtNutrient("kcal", shown.kcal)}</div>
          <div className="mt-1 text-sm font-semibold text-muted">kcal {mode === "porzione" ? "a porzione" : "ogni 100 g"}</div>
        </div>
        {per100 > 0 && (
          <div className="inline-flex rounded-full bg-ink/[.07] p-1 text-sm font-bold" role="tablist">
            {(["porzione", "100g"] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`rounded-full px-3.5 py-1.5 ${mode === m ? "bg-ink text-paper" : "text-ink/70"}`}>
                {m === "porzione" ? "Porzione" : "100 g"}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex h-4 overflow-hidden rounded-full" role="img" aria-label={`Calorie da carboidrati ${Math.round(segs[0].v * 100)}%, grassi ${Math.round(segs[1].v * 100)}%, proteine ${Math.round(segs[2].v * 100)}%`}>
        {segs.map((s) => <div key={s.k} className={s.cls} style={{ width: `${s.v * 100}%` }} />)}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-muted">
        {segs.map((s) => <span key={s.k} className="inline-flex items-center gap-1.5"><i className={`h-2.5 w-2.5 rounded-full ${s.cls}`} />{s.k} {Math.round(s.v * 100)}%</span>)}
      </div>

      <dl className="mt-4 divide-y divide-line">
        {ORDER.map((k) => (
          <div key={k} className={`flex justify-between py-2 ${SUB.has(k) ? "pl-5 text-muted" : "font-semibold"}`}>
            <dt>{NUTRIENT_LABEL[k].label}</dt>
            <dd className="tabular-nums">{fmtNutrient(k, shown[k])} {NUTRIENT_LABEL[k].unit}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-3 text-sm text-muted">
        {weak
          ? "Valori dichiarati dalla fonte: con i miei dati riconosco troppo pochi ingredienti."
          : `Calcolato su ${n.counted} ingredienti${n.skipped.length ? `, ne mancano ${n.skipped.length}` : ""}. Sono stime sui valori medi di ogni alimento.`}
        {n.skipped.length > 0 && (
          <button className="ml-1.5 font-bold underline underline-offset-4" onClick={() => setDetails((d) => !d)}>{details ? "Nascondi" : "Quali?"}</button>
        )}
      </p>
      {details && (
        <ul className="mt-2 space-y-0.5 text-sm text-muted">
          {n.skipped.map((s) => <li key={s.name}>{s.name}: {s.reason}</li>)}
        </ul>
      )}
    </div>
  );
}
