import { useState } from "react";
import { Check } from "lucide-react";
import type { Ingredient, Unit } from "../types";
import type { IngredientCheck } from "../lib/pantry";
import { factorFromAvailable, formatQuantity, scaleIngredient, toIngredientUnit } from "../lib/quantity";
import { Sheet } from "./ui";

interface Props {
  ingredients: Ingredient[];
  factor: number;
  limitId: string | null;
  checks?: Map<string, IngredientCheck>;
  onLimit: (ingId: string, factor: number) => void;
}

const STATUS = {
  ok: { cls: "bg-basil", label: "In dispensa" },
  partial: { cls: "bg-tangerine", label: "Ne hai meno del necessario" },
  missing: { cls: "bg-tomato", label: "Non in dispensa" },
} as const;

export function IngredientList({ ingredients, factor, limitId, checks, onLimit }: Props) {
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Ingredient | null>(null);
  const [val, setVal] = useState("");

  const groups: Array<{ name?: string; items: Ingredient[] }> = [];
  for (const i of ingredients) {
    const last = groups[groups.length - 1];
    if (last && last.name === i.group) last.items.push(i); else groups.push({ name: i.group, items: [i] });
  }

  const open = (i: Ingredient) => {
    if (i.qty === null) return;
    const q = scaleIngredient(i, factor, true);
    const base = toIngredientUnit(q.qty ?? 0, q.unit, i);
    setVal(String(Math.round(base * 100) / 100).replace(".", ","));
    setEditing(i);
  };
  const apply = () => {
    const n = parseFloat(val.replace(",", "."));
    if (editing && n > 0) { const f = factorFromAvailable(editing, n); if (f) onLimit(editing.id, f); }
    setEditing(null);
  };

  return (
    <>
      {groups.map((g, gi) => (
        <div key={gi} className={gi ? "mt-5" : ""}>
          {g.name && <h3 className="mb-1 text-lg font-bold">{g.name}</h3>}
          <ul>
            {g.items.map((i) => {
              const { qty, unit } = scaleIngredient(i, factor, i.id === limitId);
              const on = ticked.has(i.id);
              const c = checks?.get(i.id);
              return (
                <li key={i.id} className="row">
                  <button role="checkbox" aria-checked={on} aria-label={`Preso: ${i.name}`}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${on ? "border-ink bg-ink text-paper" : "border-line"}`}
                    onClick={() => setTicked((s) => { const n = new Set(s); if (on) n.delete(i.id); else n.add(i.id); return n; })}>
                    {on && <Check size={18} strokeWidth={3} />}
                  </button>
                  <button disabled={i.qty === null} onClick={() => open(i)}
                    className={`min-w-[5.5rem] text-left font-display text-xl font-bold tabular-nums ${i.qty === null ? "text-muted" : "underline decoration-ink/25 decoration-2 underline-offset-[6px]"} ${on ? "opacity-40" : ""} ${i.id === limitId ? "rounded-lg bg-lemon px-2 on-block no-underline" : ""}`}
                    aria-label={i.qty === null ? "Quanto basta" : `${formatQuantity(qty, unit as Unit)}: tocca per dire quanto ne hai`}>
                    {formatQuantity(qty, unit as Unit)}
                  </button>
                  <span className={`flex-1 ${on ? "line-through opacity-40" : ""}`}>
                    {i.name}{i.optional && <em className="text-muted"> (facoltativo)</em>}
                    {i.note && <span className="block text-sm text-muted">{i.note}</span>}
                  </span>
                  {c && !c.staple && <span title={STATUS[c.status].label} aria-label={STATUS[c.status].label} className={`h-3 w-3 shrink-0 rounded-full ${STATUS[c.status].cls}`} />}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Quanto ne hai?">
        {editing && (
          <div className="space-y-4">
            <p className="text-muted">Dimmi quanto <b className="text-ink">{editing.name}</b> hai davvero: adatto tutte le altre dosi in proporzione.</p>
            <div className="flex items-center gap-3">
              <input autoFocus inputMode="decimal" className="field max-w-[9rem] text-2xl font-bold" value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && apply()} aria-label="Quantità disponibile" />
              <span className="text-xl font-bold">{editing.unit === "pz" ? "" : editing.unit}</span>
            </div>
            <button className="btn-primary w-full" onClick={apply}>Adatta la ricetta</button>
          </div>
        )}
      </Sheet>
    </>
  );
}
