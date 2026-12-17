import { useState } from "react";
import { Camera, LoaderCircle, Receipt, Refrigerator } from "lucide-react";
import { Link } from "react-router-dom";
import type { Unit } from "../types";
import { UNITS } from "../types";
import { useStore } from "../store/store";
import { fileToJpeg } from "../lib/images";
import { geminiDetect, ocrReceipt, type Detected } from "../lib/vision";
import { parseReceiptText } from "../lib/receipt";
import { Segmented, Sheet } from "./ui";

interface Row extends Detected { on: boolean; id: number }

/** Foto dello scontrino o del frigo → elenco di prodotti da confermare → dispensa. */
export function ScanSheet({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (items: Detected[]) => void }) {
  const { settings, index } = useStore();
  const [kind, setKind] = useState<"scontrino" | "frigo">("scontrino");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const key = settings.geminiKey?.trim();

  const reset = () => { setRows(null); setError(null); setBusy(null); };

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    setError(null); setRows(null);
    try {
      setBusy("Preparo la foto…");
      const imgs = await Promise.all([...files].slice(0, 4).map((f) => fileToJpeg(f, kind === "scontrino" ? 1800 : 1280, 0.85)));
      let found: Detected[] = [];
      if (key) {
        setBusy("Leggo la foto con Gemini…");
        found = await geminiDetect(kind, imgs, key, index);
      } else if (kind === "scontrino") {
        setBusy("Leggo lo scontrino (la prima volta scarica il dizionario, ci vuole un po')…");
        let text = "";
        for (const im of imgs) text += (await ocrReceipt(im, (p) => setBusy(`Leggo lo scontrino… ${Math.round(p * 100)}%`))) + "\n";
        found = parseReceiptText(text, index);
      } else {
        throw new Error("Per riconoscere il frigo serve una chiave Gemini gratuita: la aggiungi in Impostazioni in due minuti.");
      }
      if (!found.length) throw new Error("Non ho riconosciuto nessun prodotto. Prova con una foto più vicina e ben illuminata.");
      setRows(found.map((f, i) => ({ ...f, on: true, id: i })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Qualcosa è andato storto.");
    } finally { setBusy(null); }
  }

  const upd = (id: number, p: Partial<Row>) => setRows((r) => r && r.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const chosen = rows?.filter((r) => r.on) ?? [];

  return (
    <Sheet open={open} onClose={() => { onClose(); reset(); }} title="Aggiungi con una foto" tall>
      {!rows && (
        <div className="space-y-5">
          <Segmented value={kind} onChange={(k) => { setKind(k); reset(); }} options={[{ value: "scontrino", label: "Scontrino" }, { value: "frigo", label: "Frigo o dispensa" }]} />
          <p className="text-muted">
            {kind === "scontrino"
              ? "Fotografa lo scontrino su un piano, ben dritto e illuminato. Riconosco i prodotti e li aggiungo con le quantità."
              : "Fotografa il frigo aperto o gli alimenti sul tavolo. Riconosco quello che vedo: poi correggi tu."}
          </p>
          <label className={`btn-primary w-full cursor-pointer !text-lg ${busy ? "pointer-events-none opacity-60" : ""}`}>
            {busy ? <LoaderCircle size={22} className="animate-spin" /> : kind === "scontrino" ? <Receipt size={22} /> : <Refrigerator size={22} />}
            {busy ?? (kind === "scontrino" ? "Scatta o scegli lo scontrino" : "Scatta o scegli la foto")}
            <input type="file" accept="image/*" multiple className="sr-only" disabled={!!busy} onChange={(e) => { void pick(e.target.files); e.target.value = ""; }} />
          </label>
          {error && (
            <p role="alert" className="rounded-2xl bg-tomato/20 px-4 py-3 text-sm font-semibold">
              {error}{" "}{!key && /Gemini/.test(error) && <Link to="/impostazioni" className="underline underline-offset-4" onClick={onClose}>Vai alle impostazioni</Link>}
            </p>
          )}
          <p className="text-sm text-muted">
            {key ? "Uso Gemini con la tua chiave gratuita: la foto viene inviata a Google per essere letta." : "Senza chiave Gemini leggo lo scontrino direttamente sul telefono: è meno preciso ma la foto non esce dal dispositivo."}
          </p>
        </div>
      )}
      {rows && (
        <div className="space-y-4">
          <p className="text-muted">Ho trovato {rows.length} prodotti. Togli la spunta a quelli da ignorare e correggi quello che serve.</p>
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-2 py-2.5">
                <input type="checkbox" className="h-6 w-6 shrink-0 accent-ink" checked={r.on} onChange={(e) => upd(r.id, { on: e.target.checked })} aria-label={`Includi ${r.name}`} />
                <input className="field !rounded-xl !px-3 !py-2 min-w-0 flex-1" value={r.name} onChange={(e) => upd(r.id, { name: e.target.value, ref: index.find(e.target.value)?.id })} aria-label="Nome" />
                <input className="field !rounded-xl !px-3 !py-2 w-20 shrink-0" inputMode="decimal" value={r.qty ?? ""} placeholder="?" onChange={(e) => { const v = parseFloat(e.target.value.replace(",", ".")); upd(r.id, { qty: isFinite(v) ? v : null }); }} aria-label="Quantità" />
                <select className="field !rounded-xl !px-2 !py-2 w-[4.5rem] shrink-0" value={r.unit} onChange={(e) => upd(r.id, { unit: e.target.value as Unit })} aria-label="Unità">
                  {UNITS.slice(0, 4).concat(["pz" as Unit]).map((u) => <option key={u} value={u}>{u === "pz" ? "pz" : u}</option>)}
                </select>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button className="btn-soft" onClick={reset}><Camera size={19} />Rifai</button>
            <button className="btn-primary flex-1" disabled={!chosen.length} onClick={() => { onAdd(chosen); onClose(); reset(); }}>Aggiungi {chosen.length} in dispensa</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
