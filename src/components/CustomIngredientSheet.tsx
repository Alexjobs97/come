import { useEffect, useState } from "react";
import type { Category, IngredientInfo } from "../types";
import { CATEGORY_LABEL } from "../lib/ingredients";
import { norm } from "../lib/text";
import { Label, Sheet } from "./ui";

const FIELDS: Array<[keyof IngredientInfo["per100"], string]> = [
  ["kcal", "Calorie (kcal)"], ["protein", "Proteine (g)"], ["carbs", "Carboidrati (g)"], ["sugars", "di cui zuccheri (g)"],
  ["fat", "Grassi (g)"], ["satFat", "di cui saturi (g)"], ["fiber", "Fibre (g)"], ["salt", "Sale (g)"],
];

/** Aggiunge un ingrediente al dizionario personale (valori per 100 g, come sull'etichetta). */
export function CustomIngredientSheet({ open, name, onClose, onSave }: { open: boolean; name: string; onClose: () => void; onSave: (i: IngredientInfo) => void }) {
  const [n, setN] = useState(name);
  const [cat, setCat] = useState<Category>("dispensa");
  const [vals, setVals] = useState<Record<string, string>>({});
  const [density, setDensity] = useState("");
  const [piece, setPiece] = useState("");
  useEffect(() => { if (open) { setN(name); setVals({}); setDensity(""); setPiece(""); } }, [open, name]);
  const num = (s: string | undefined) => { const v = parseFloat((s ?? "").replace(",", ".")); return isFinite(v) && v >= 0 ? v : 0; };

  const save = () => {
    if (!n.trim()) return;
    const per100 = Object.fromEntries(FIELDS.map(([k]) => [k, num(vals[k])])) as unknown as IngredientInfo["per100"];
    const base = norm(n).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    onSave({
      id: `mio-${base}`, name: n.trim(), aliases: [n.trim().toLowerCase()], cat, per100,
      ...(num(density) > 0 ? { density: num(density) } : {}),
      ...(num(piece) > 0 ? { pieceG: num(piece) } : {}),
    });
  };

  return (
    <Sheet open={open} onClose={onClose} title="Aggiungi al dizionario" tall>
      <p className="mb-4 text-muted">Inserisci i valori per 100 g, come stanno sull'etichetta. Poi calcolo le calorie e riconosco l'ingrediente in dispensa e nella spesa.</p>
      <div className="space-y-4">
        <div><Label>Nome</Label><input className="field" value={n} onChange={(e) => setN(e.target.value)} /></div>
        <div>
          <Label>Reparto</Label>
          <select className="field" value={cat} onChange={(e) => setCat(e.target.value as Category)}>
            {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {FIELDS.map(([k, label]) => (
            <div key={k}><Label>{label}</Label><input className="field" inputMode="decimal" value={vals[k] ?? ""} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} /></div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label hint="g/ml, se liquido">Densità</Label><input className="field" inputMode="decimal" value={density} onChange={(e) => setDensity(e.target.value)} placeholder="es. 1,03" /></div>
          <div><Label hint="se si conta a pezzi">Peso di un pezzo (g)</Label><input className="field" inputMode="decimal" value={piece} onChange={(e) => setPiece(e.target.value)} /></div>
        </div>
        <button className="btn-primary w-full" onClick={save} disabled={!n.trim()}>Salva ingrediente</button>
      </div>
    </Sheet>
  );
}
