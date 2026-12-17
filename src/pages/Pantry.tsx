import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Plus, Refrigerator, Sparkles, TriangleAlert } from "lucide-react";
import type { PantryItem, Unit } from "../types";
import { UNITS } from "../types";
import { useStore } from "../store/store";
import { CATEGORY_EMOJI, CATEGORY_LABEL, AISLE_ORDER } from "../lib/ingredients";
import { parseIngredientLine } from "../lib/parser";
import { formatQuantity } from "../lib/quantity";
import { mergePantryItem } from "../lib/pantry";
import { addManualItem, restockSuggestions } from "../lib/shopping";
import { capitalize, uid } from "../lib/text";
import { ScanSheet } from "../components/ScanSheet";
import { Empty, Label, Sheet, useToast } from "../components/ui";
import type { Detected } from "../lib/vision";

const daysTo = (iso?: string) => { if (!iso) return null; const d = new Date(iso + "T12:00:00"); return Number.isNaN(+d) ? null : Math.round((+d - Date.now()) / 86400000); };
const expiryText = (d: number) => (d < 0 ? "scaduto" : d === 0 ? "scade oggi" : d === 1 ? "scade domani" : `scade tra ${d} giorni`);

export default function Pantry() {
  const { pantry, shopping, index, save, saveMany, remove } = useStore();
  const toast = useToast();
  const [text, setText] = useState("");
  const [scan, setScan] = useState(false);
  const [edit, setEdit] = useState<PantryItem | null>(null);

  const typed = useMemo(() => (text.trim() ? parseIngredientLine(text, index) : null), [text, index]);
  const suggestions = useMemo(() => (typed ? index.suggest(typed.name, 6) : []), [typed, index]);

  const add = (name: string, qty: number | null, unit: Unit, ref?: string) => {
    const info = ref ? index.get(ref) : index.find(name);
    const item: PantryItem = { id: uid(), name: name.trim(), ref: info?.id, qty, unit: qty === null ? (info?.stockUnit ?? unit) : unit, updatedAt: Date.now() };
    const { item: merged } = mergePantryItem(pantry, item, index);
    save("pantry", merged);
    return merged;
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typed) return;
    add(typed.name, typed.qty, typed.unit, typed.ref);
    toast(`${capitalize(typed.name)} in dispensa`);
    setText("");
  };
  const addDetected = (items: Detected[]) => {
    let list = pantry;
    const out: PantryItem[] = [];
    for (const d of items) {
      const info = d.ref ? index.get(d.ref) : index.find(d.name);
      const base: PantryItem = { id: uid(), name: d.name, ref: info?.id, qty: d.qty, unit: d.qty === null ? (info?.stockUnit ?? d.unit) : d.unit, updatedAt: Date.now() };
      const { item } = mergePantryItem(list, base, index);
      list = [...list.filter((p) => p.id !== item.id), item];
      out.push(item);
    }
    saveMany("pantry", out);
    toast(`${out.length} prodotti aggiunti alla dispensa`);
  };

  const live = pantry.filter((p) => p.qty !== 0);
  const finished = pantry.filter((p) => p.qty === 0);
  const expiring = live.filter((p) => { const d = daysTo(p.expiry); return d !== null && d <= 3; });
  const restock = restockSuggestions(pantry, shopping, index);

  const groups = useMemo(() => {
    const m = new Map<string, PantryItem[]>();
    for (const p of live) { const c = (index.get(p.ref) ?? index.find(p.name))?.cat ?? "altro"; m.set(c, [...(m.get(c) ?? []), p]); }
    return [...m.entries()].sort((a, b) => AISLE_ORDER.indexOf(a[0]) - AISLE_ORDER.indexOf(b[0])).map(([cat, items]) => ({ cat, items: items.sort((a, b) => a.name.localeCompare(b.name, "it")) }));
  }, [live, index]);

  const toShopping = (items: PantryItem[]) => {
    let list = shopping; const changed = [];
    for (const p of items) { const r = addManualItem(list, p.name, p.minQty ?? null, p.unit, index); list = r.list; changed.push(r.item); }
    saveMany("shopping", changed);
    toast(`${items.length} ${items.length === 1 ? "prodotto aggiunto" : "prodotti aggiunti"} alla spesa`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-4xl font-bold">Dispensa</h1>
        <div className="flex gap-2">
          <button className="btn-soft" onClick={() => setScan(true)}><Camera size={20} />Foto</button>
          <Link to="/consigli" className="btn-ink"><Sparkles size={19} />Cosa cucino</Link>
        </div>
      </div>

      <form onSubmit={submit}>
        <div className="relative">
          <input className="h-14 w-full rounded-full border-2 border-ink bg-panel pl-5 pr-16 text-lg font-semibold outline-none focus:ring-4 focus:ring-ink/10" value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Cosa hai comprato? Es. 500 g pasta" aria-label="Aggiungi alla dispensa" enterKeyHint="done" />
          <button className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-tomato text-block-ink disabled:opacity-40" disabled={!typed} aria-label="Aggiungi"><Plus size={22} /></button>
        </div>
        {suggestions.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-2" aria-label="Suggerimenti">
            {suggestions.map((s) => (
              <button type="button" key={s.id} className="chip bg-lemon on-block" onClick={() => { add(s.name, typed!.qty, typed!.unit, s.id); toast(`${s.name} in dispensa`); setText(""); }}>
                {typed!.qty !== null && <b>{formatQuantity(typed!.qty, typed!.unit)}</b>}{s.name}
              </button>
            ))}
          </div>
        )}
      </form>

      {expiring.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl bg-tangerine/30 p-4">
          <TriangleAlert size={22} className="mt-0.5 shrink-0" />
          <p className="font-semibold">In scadenza: {expiring.map((p) => `${p.name} (${expiryText(daysTo(p.expiry)!)})`).join(", ")}. <Link to="/consigli" className="underline underline-offset-4">Cucinali per primi</Link></p>
        </div>
      )}

      {restock.length > 0 && (
        <div className="rounded-2xl bg-ink/[.06] p-4">
          <p className="font-semibold">Da ricomprare: {restock.map((p) => p.name).join(", ")}.</p>
          <button className="btn-ink mt-3" onClick={() => toShopping(restock)}>Aggiungi alla spesa</button>
        </div>
      )}

      {!pantry.length ? (
        <Empty icon={<Refrigerator size={30} />} title="La dispensa è vuota" text="Scrivi qui sopra cosa hai in casa, oppure fotografa uno scontrino o il frigo e ci penso io. Poi ti dico cosa puoi cucinare.">
          <button className="btn-primary" onClick={() => setScan(true)}><Camera size={20} />Fotografa lo scontrino</button>
        </Empty>
      ) : (
        <div className="space-y-7">
          {groups.map((g) => (
            <section key={g.cat} aria-label={CATEGORY_LABEL[g.cat]}>
              <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><span aria-hidden>{CATEGORY_EMOJI[g.cat]}</span>{CATEGORY_LABEL[g.cat]}</h2>
              <ul>
                {g.items.map((p) => {
                  const d = daysTo(p.expiry);
                  return (
                    <li key={p.id}>
                      <button className="row w-full text-left" onClick={() => setEdit(p)}>
                        <span className="flex-1 text-[17px] font-semibold">{capitalize(p.name)}</span>
                        {d !== null && d <= 7 && <span className={`chip !min-h-0 !py-0.5 text-xs ${d <= 3 ? "bg-tomato on-block" : "bg-lemon on-block"}`}>{expiryText(d)}</span>}
                        <span className="font-display text-lg font-bold tabular-nums">{p.qty === null ? <span className="text-sm font-semibold text-muted">c'è</span> : formatQuantity(p.qty, p.unit)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {finished.length > 0 && (
            <section>
              <h2 className="mb-1 text-lg font-bold">Finiti</h2>
              <ul>{finished.map((p) => (
                <li key={p.id} className="row">
                  <span className="flex-1 text-muted line-through">{capitalize(p.name)}</span>
                  <button className="chip bg-ink/[.07]" onClick={() => toShopping([p])}>Alla spesa</button>
                  <button className="chip bg-ink/[.07]" onClick={() => setEdit(p)}>Modifica</button>
                </li>
              ))}</ul>
            </section>
          )}
        </div>
      )}

      <ScanSheet open={scan} onClose={() => setScan(false)} onAdd={addDetected} />
      <EditSheet item={edit} onClose={() => setEdit(null)} onSave={(p) => { save("pantry", p); setEdit(null); }} onDelete={(p) => { remove("pantry", p.id); setEdit(null); toast("Tolto dalla dispensa"); }} />
    </div>
  );
}

function EditSheet({ item, onClose, onSave, onDelete }: { item: PantryItem | null; onClose: () => void; onSave: (p: PantryItem) => void; onDelete: (p: PantryItem) => void }) {
  const [f, setF] = useState<{ id: string; name: string; qty: string; unit: Unit; expiry: string; min: string } | null>(null);
  if (!item && f) setF(null);
  if (item && f?.id !== item.id) setF({ id: item.id, name: item.name, qty: item.qty === null ? "" : String(item.qty).replace(".", ","), unit: item.unit, expiry: item.expiry ?? "", min: item.minQty ? String(item.minQty) : "" });
  const num = (s: string) => { const v = parseFloat(s.replace(",", ".")); return isFinite(v) && v >= 0 ? v : null; };
  const build = (qty?: number | null): PantryItem => ({ ...item!, name: f!.name.trim() || item!.name, qty: qty !== undefined ? qty : num(f!.qty), unit: f!.unit, expiry: f!.expiry || undefined, minQty: num(f!.min) ?? undefined });
  return (
    <Sheet open={!!item} onClose={onClose} title={item ? capitalize(item.name) : ""}>
      {item && f && (
        <div className="space-y-4">
          <div><Label>Nome</Label><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label hint="vuoto = c'è, non so quanto">Quantità</Label><input className="field" inputMode="decimal" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></div>
            <div><Label>Unità</Label>
              <select className="field" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value as Unit })}>{UNITS.map((u) => <option key={u} value={u}>{u === "pz" ? "pezzi" : u}</option>)}</select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Scadenza</Label><input className="field" type="date" value={f.expiry} onChange={(e) => setF({ ...f, expiry: e.target.value })} /></div>
            <div><Label hint="da ricomprare sotto">Scorta minima</Label><input className="field" inputMode="decimal" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} /></div>
          </div>
          <button className="btn-primary w-full" onClick={() => onSave(build())}>Salva</button>
          <div className="flex gap-2">
            <button className="btn-soft flex-1" onClick={() => onSave(build(0))}>È finito</button>
            <button className="btn-soft flex-1 !text-tomato" onClick={() => onDelete(item)}>Elimina</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
