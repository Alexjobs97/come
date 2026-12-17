import { useMemo, useState } from "react";
import { Check, Copy, Plus, ShoppingBasket, Trash2 } from "lucide-react";
import type { ShoppingItem } from "../types";
import { useStore } from "../store/store";
import { CATEGORY_EMOJI, CATEGORY_LABEL } from "../lib/ingredients";
import { parseIngredientLine } from "../lib/parser";
import { formatQuantity } from "../lib/quantity";
import { mergePantryItem } from "../lib/pantry";
import { addManualItem, groupByAisle, pantryFromShopping, restockSuggestions } from "../lib/shopping";
import { listToText } from "../lib/share";
import { capitalize } from "../lib/text";
import { copyText } from "../components/ShareSheet";
import { Empty, useToast } from "../components/ui";

export default function Shopping() {
  const { shopping, pantry, index, saveMany, remove } = useStore();
  const toast = useToast();
  const [text, setText] = useState("");
  const typed = useMemo(() => (text.trim() ? parseIngredientLine(text, index) : null), [text, index]);
  const suggestions = useMemo(() => (typed ? index.suggest(typed.name, 5) : []), [typed, index]);

  const groups = useMemo(() => groupByAisle(shopping, index), [shopping, index]);
  const open = shopping.filter((s) => !s.checked);
  const done = shopping.filter((s) => s.checked);
  const restock = restockSuggestions(pantry, shopping, index);

  const addManual = (name: string, qty: number | null, unit: ShoppingItem["unit"]) => {
    const r = addManualItem(shopping, name, qty, unit, index);
    saveMany("shopping", [r.item]);
  };
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (typed) { addManual(typed.name, typed.qty, typed.unit); setText(""); } };
  const toggle = (s: ShoppingItem) => saveMany("shopping", [{ ...s, checked: !s.checked }]);

  /** Dopo la spesa: i prodotti spuntati vanno in dispensa e spariscono dalla lista. */
  const toPantry = () => {
    let list = pantry;
    const out = [];
    for (const s of done) {
      const { item } = mergePantryItem(list, pantryFromShopping(s, index), index);
      list = [...list.filter((p) => p.id !== item.id), item];
      out.push(item);
    }
    saveMany("pantry", out);
    done.forEach((s) => remove("shopping", s.id));
    toast(out.length === 1 ? "1 prodotto messo in dispensa" : `${out.length} prodotti messi in dispensa`);
  };

  const share = async () => {
    const ok = await copyText(listToText(open));
    toast(ok ? "Lista copiata negli appunti" : "Non riesco a copiare");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl font-bold">Spesa</h1>
          {shopping.length > 0 && <p className="mt-1 font-semibold text-muted">{done.length} di {shopping.length} presi</p>}
        </div>
        {open.length > 0 && <button className="btn-soft" onClick={share}><Copy size={19} />Copia la lista</button>}
      </div>

      <form onSubmit={submit}>
        <div className="relative">
          <input className="h-14 w-full rounded-full border-2 border-ink bg-panel pl-5 pr-16 text-lg font-semibold outline-none focus:ring-4 focus:ring-ink/10" value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Cosa ti serve? Es. 2 l latte" aria-label="Aggiungi alla spesa" enterKeyHint="done" />
          <button className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-tomato text-block-ink disabled:opacity-40" disabled={!typed} aria-label="Aggiungi"><Plus size={22} /></button>
        </div>
        {suggestions.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button type="button" key={s.id} className="chip bg-lemon on-block" onClick={() => { addManual(s.name, typed!.qty, typed!.unit); setText(""); }}>
                {typed!.qty !== null && <b>{formatQuantity(typed!.qty, typed!.unit)}</b>}{s.name}
              </button>
            ))}
          </div>
        )}
      </form>

      {restock.length > 0 && (
        <section className="rounded-2xl bg-ink/[.06] p-4" aria-label="Stanno finendo">
          <h2 className="mb-2 text-lg font-bold">In dispensa sta finendo</h2>
          <div className="flex flex-wrap gap-2">
            {restock.map((p) => <button key={p.id} className="chip border-2 border-ink" onClick={() => addManual(p.name, p.minQty ?? null, p.unit)}><Plus size={14} />{capitalize(p.name)}</button>)}
          </div>
          {restock.length > 1 && <button className="mt-3 text-sm font-bold underline underline-offset-4" onClick={() => restock.forEach((p) => addManual(p.name, p.minQty ?? null, p.unit))}>Aggiungi tutti</button>}
        </section>
      )}

      {!shopping.length ? (
        <Empty icon={<ShoppingBasket size={30} />} title="La lista è vuota" text="Scrivi cosa ti serve, oppure apri una ricetta e tocca «Alla spesa»: aggiungo solo quello che non hai in dispensa." />
      ) : (
        <div className="space-y-7">
          {groups.map((g) => (
            <section key={g.cat} aria-label={CATEGORY_LABEL[g.cat]}>
              <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><span aria-hidden>{CATEGORY_EMOJI[g.cat]}</span>{CATEGORY_LABEL[g.cat]}</h2>
              <ul>
                {g.items.map((s) => (
                  <li key={s.id} className="row">
                    <button role="checkbox" aria-checked={s.checked} aria-label={`Preso: ${s.name}`} onClick={() => toggle(s)}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 ${s.checked ? "border-ink bg-ink text-paper" : "border-line"}`}>
                      {s.checked && <Check size={20} strokeWidth={3} />}
                    </button>
                    <button className={`flex-1 text-left ${s.checked ? "opacity-40 line-through" : ""}`} onClick={() => toggle(s)}>
                      <span className="text-[17px] font-semibold">{capitalize(s.name)}</span>
                      {s.fromRecipes?.length ? <span className="block text-sm text-muted">{s.fromRecipes.join(", ")}</span> : null}
                    </button>
                    <span className={`font-display text-lg font-bold tabular-nums ${s.checked ? "opacity-40" : ""}`}>{s.qty === null ? "" : formatQuantity(s.qty, s.unit)}</span>
                    <button className="iconbtn -mr-2" aria-label={`Togli ${s.name}`} onClick={() => remove("shopping", s.id)}><Trash2 size={18} className="text-muted" /></button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <div className="safe-b sticky bottom-20 z-20 md:bottom-4">
          <button className="btn-primary w-full !text-lg" onClick={toPantry}><Check size={22} />Ho finito: metti {done.length} {done.length === 1 ? "prodotto" : "prodotti"} in dispensa</button>
        </div>
      )}
    </div>
  );
}
