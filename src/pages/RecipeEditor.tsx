import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Camera, ImageOff, Plus, Wand2, X } from "lucide-react";
import type { Difficulty, IngredientInfo, Recipe } from "../types";
import { useStore } from "../store/store";
import { COURSES, CUISINES, parseIngredientBlock, suggestClassification } from "../lib/parser";
import { ingredientsToText, stepsToText, textToSteps } from "../lib/serialize";
import { formatQuantity } from "../lib/quantity";
import { fileToJpeg } from "../lib/images";
import { uid } from "../lib/text";
import { ImportPanel, type ImportResult } from "../components/ImportPanel";
import { CustomIngredientSheet } from "../components/CustomIngredientSheet";
import { Label, Segmented, useToast } from "../components/ui";
import { courseStyle, COURSE_PLURAL } from "../theme";

interface Draft {
  title: string; description: string; servings: string; servingsLabel: string; prep: string; cook: string;
  difficulty: Difficulty; course: string; cuisine: string; tags: string[]; ing: string; steps: string; source: string;
}
const empty: Draft = { title: "", description: "", servings: "4", servingsLabel: "", prep: "", cook: "", difficulty: "media", course: "", cuisine: "", tags: [], ing: "", steps: "", source: "" };

const toDraft = (r: Recipe): Draft => ({
  title: r.title, description: r.description ?? "", servings: String(r.servings), servingsLabel: r.servingsLabel ?? "",
  prep: r.prepMin ? String(r.prepMin) : "", cook: r.cookMin ? String(r.cookMin) : "", difficulty: r.difficulty,
  course: r.course ?? "", cuisine: r.cuisine ?? "", tags: r.tags, ing: ingredientsToText(r.ingredients), steps: stepsToText(r.steps), source: r.source ?? "",
});

const int = (s: string): number | undefined => { const n = parseInt(s, 10); return n > 0 ? n : undefined; };

export default function RecipeEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { recipes, index, settings, getImage, save, remove, updateSettings } = useStore();
  const existing = id ? recipes.find((r) => r.id === id) : undefined;
  const [d, setD] = useState<Draft>(empty);
  const [image, setImage] = useState<string | null | undefined>(undefined); // undefined = invariata, null = rimossa
  const [imported, setImported] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState("");
  const [custom, setCustom] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (existing && !loaded.current) { loaded.current = true; setD(toDraft(existing)); }
  }, [existing]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  const parsed = useMemo(() => parseIngredientBlock(d.ing, index), [d.ing, index]);
  const unknown = parsed.filter((i) => !i.ref && !index.find(i.name));
  const shownImage = image === undefined ? getImage(existing?.imageId) : image ?? undefined;
  const allTags = useMemo(() => [...new Set(recipes.flatMap((r) => r.tags))].sort(), [recipes]);
  const allCuisines = useMemo(() => [...new Set([...CUISINES, ...recipes.map((r) => r.cuisine).filter(Boolean) as string[]])], [recipes]);

  function onImported({ draft, image: img, note }: ImportResult) {
    const cls = suggestClassification({ title: draft.title, ingredients: draft.ingredients, totalMin: draft.totalMin, prepMin: draft.prepMin, cookMin: draft.cookMin, steps: draft.steps }, index);
    setD({
      title: draft.title, description: draft.description ?? "", servings: String(draft.servings ?? 4), servingsLabel: draft.servingsLabel ?? "",
      prep: draft.prepMin ? String(draft.prepMin) : "", cook: draft.cookMin ? String(draft.cookMin) : "",
      difficulty: cls.difficulty, course: draft.course ?? cls.course ?? "", cuisine: draft.cuisine ?? "",
      tags: [...new Set([...cls.tags, ...draft.keywords.slice(0, 4)])],
      ing: ingredientsToText(draft.ingredients), steps: draft.steps.map((s) => s.text).join("\n\n"), source: draft.source ?? "",
    });
    if (img) setImage(img);
    setImported(note ?? "Importata: controlla i campi e salva.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function suggest() {
    const ingredients = parsed;
    const steps = textToSteps(d.steps);
    const c = suggestClassification({ title: d.title, ingredients, prepMin: int(d.prep), cookMin: int(d.cook), steps }, index);
    setD((p) => ({ ...p, course: p.course || c.course || "", difficulty: c.difficulty, tags: [...new Set([...p.tags, ...c.tags])] }));
    toast("Ho suggerito portata, difficoltà e tag");
  }

  function addTag(raw: string) {
    const t = raw.trim().toLowerCase().replace(/^#/, "");
    if (t && !d.tags.includes(t)) set("tags", [...d.tags, t]);
    setTagInput("");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!d.title.trim()) { toast("Scrivi il titolo della ricetta"); document.getElementById("title")?.focus(); return; }
    const now = Date.now();
    const prep = int(d.prep), cook = int(d.cook);
    const ingredients = parsed.map((p) => {
      const old = existing?.ingredients.find((o) => o.name === p.name && o.qty === p.qty && o.unit === p.unit);
      return old ? { ...p, id: old.id } : p;
    });
    const steps = textToSteps(d.steps, existing?.steps);
    let course = d.course;
    if (!course) course = suggestClassification({ title: d.title, ingredients, totalMin: undefined, prepMin: prep, cookMin: cook, steps }, index).course ?? "";

    let imageId = existing?.imageId;
    if (image !== undefined) {
      if (imageId) remove("image", imageId);
      imageId = undefined;
      if (image) { imageId = uid(); save("image", { id: imageId, data: image, updatedAt: now }); }
    }
    const r: Recipe = {
      ...(existing ?? { id: uid(), notes: [], createdAt: now }),
      title: d.title.trim(), description: d.description.trim() || undefined,
      servings: int(d.servings) ?? 4, servingsLabel: d.servingsLabel.trim() || undefined,
      prepMin: prep, cookMin: cook, totalMin: prep || cook ? (prep ?? 0) + (cook ?? 0) : undefined,
      difficulty: d.difficulty, course: course || undefined, cuisine: d.cuisine.trim().toLowerCase() || undefined,
      tags: d.tags, ingredients, steps, source: d.source.trim() || undefined, imageId, updatedAt: now,
    } as Recipe;
    const saved = save("recipe", r);
    toast(existing ? "Ricetta aggiornata" : "Ricetta salvata");
    nav(`/r/${saved.id}`, { replace: true });
  }

  const addToDictionary = (info: IngredientInfo) => {
    updateSettings({ customIngredients: [...settings.customIngredients.filter((x) => x.id !== info.id), info] });
    setCustom(null);
    toast(`«${info.name}» aggiunto al dizionario`);
  };

  if (id && !existing && recipes.length) return <p className="py-12 text-muted">Ricetta non trovata.</p>;

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-7 pb-8">
      <div className="flex items-center gap-2">
        <button type="button" className="iconbtn -ml-2" aria-label="Indietro" onClick={() => nav(-1)}><ArrowLeft size={24} /></button>
        <h1 className="text-3xl font-bold">{existing ? "Modifica ricetta" : "Nuova ricetta"}</h1>
      </div>

      {!existing && <ImportPanel index={index} onImported={onImported} />}
      {imported && <p role="status" className="rounded-2xl bg-basil/30 px-4 py-3 text-sm font-semibold">{imported}</p>}

      <div>
        <Label>Titolo</Label>
        <input id="title" className="field font-display text-2xl font-bold" value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="Spaghetti alla carbonara" autoComplete="off" />
      </div>

      <div>
        <Label hint="facoltativa">Foto</Label>
        <div className="flex items-center gap-3">
          <div className="flex h-24 w-32 items-center justify-center overflow-hidden rounded-2xl bg-ink/[.07]">
            {shownImage ? <img src={shownImage} alt="" className="h-full w-full object-cover" /> : <ImageOff size={26} className="text-muted" />}
          </div>
          <label className="btn-soft cursor-pointer"><Camera size={20} />{shownImage ? "Cambia" : "Aggiungi foto"}
            <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setImage(await fileToJpeg(f)); e.target.value = ""; }} />
          </label>
          {shownImage && <button type="button" className="iconbtn" aria-label="Rimuovi foto" onClick={() => setImage(null)}><X size={20} /></button>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div><Label>Dosi per</Label><input className="field" inputMode="numeric" value={d.servings} onChange={(e) => set("servings", e.target.value)} /></div>
        <div><Label hint="es. biscotti">Unità</Label><input className="field" value={d.servingsLabel} onChange={(e) => set("servingsLabel", e.target.value)} placeholder="persone" /></div>
        <div><Label hint="minuti">Preparazione</Label><input className="field" inputMode="numeric" value={d.prep} onChange={(e) => set("prep", e.target.value)} /></div>
        <div><Label hint="minuti">Cottura</Label><input className="field" inputMode="numeric" value={d.cook} onChange={(e) => set("cook", e.target.value)} /></div>
      </div>

      <div>
        <Label>Difficoltà</Label>
        <Segmented value={d.difficulty} onChange={(v) => set("difficulty", v)} options={[{ value: "facile", label: "Facile" }, { value: "media", label: "Media" }, { value: "difficile", label: "Difficile" }]} />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-sm font-bold">Tipo di piatto</span>
          <button type="button" className="inline-flex items-center gap-1.5 text-sm font-bold underline underline-offset-4" onClick={suggest}><Wand2 size={15} />Suggerisci</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {COURSES.map((c) => {
            const st = courseStyle(c); const on = d.course === c;
            return <button type="button" key={c} aria-pressed={on} onClick={() => set("course", on ? "" : c)} className={`chip ${st.bg} ${st.dark ? "text-white" : "on-block"} ${on ? "ring-[3px] ring-ink" : "opacity-60"}`}>{COURSE_PLURAL[c]?.replace(/i$/, "o").replace(/e$/, "a") ?? c}</button>;
          })}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Cucina di origine</Label>
          <input className="field" list="cuisines" value={d.cuisine} onChange={(e) => set("cuisine", e.target.value)} placeholder="italiana, giapponese…" />
          <datalist id="cuisines">{allCuisines.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div>
          <Label hint="invio per aggiungere">Tag</Label>
          <input className="field" list="tags" value={tagInput} onChange={(e) => { const v = e.target.value; if (v.endsWith(",")) addTag(v.slice(0, -1)); else setTagInput(v); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(tagInput); } }} onBlur={() => tagInput && addTag(tagInput)} placeholder="pasta, torta, veloce…" />
          <datalist id="tags">{allTags.map((t) => <option key={t} value={t} />)}</datalist>
        </div>
      </div>
      {d.tags.length > 0 && (
        <div className="-mt-3 flex flex-wrap gap-2">
          {d.tags.map((t) => <button type="button" key={t} className="chip bg-ink/[.08]" onClick={() => set("tags", d.tags.filter((x) => x !== t))} aria-label={`Togli il tag ${t}`}>{t}<X size={14} /></button>)}
        </div>
      )}

      <div>
        <Label hint="un ingrediente per riga">Ingredienti</Label>
        <textarea className="field min-h-[12rem] font-medium leading-relaxed" value={d.ing} onChange={(e) => set("ing", e.target.value)}
          placeholder={"250 g farina 00\n3 uova\n1/2 cucchiaino di sale\nolio extravergine q.b.\n\nPer la crema:\n500 ml latte"} spellCheck={false} />
        {parsed.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Come ho letto gli ingredienti">
            {parsed.map((i) => (
              <li key={i.id} className={`rounded-full px-3 py-1 text-sm font-semibold ${i.ref || index.find(i.name) ? "bg-basil/25" : "bg-tangerine/30"}`}>
                <b>{formatQuantity(i.qty, i.unit)}</b> {i.name}
              </li>
            ))}
          </ul>
        )}
        {unknown.length > 0 && (
          <p className="mt-2 text-sm text-muted">
            Non conosco {unknown.map((u, k) => (
              <span key={u.id}>{k ? ", " : ""}<button type="button" className="font-bold underline underline-offset-4" onClick={() => setCustom(u.name)}>{u.name}</button></span>
            ))}: senza i suoi valori non entra nel calcolo nutrizionale. Tocca il nome per aggiungerlo.
          </p>
        )}
      </div>

      <div>
        <Label hint="separa i passaggi con una riga vuota">Preparazione</Label>
        <textarea className="field min-h-[12rem] leading-relaxed" value={d.steps} onChange={(e) => set("steps", e.target.value)}
          placeholder={"Mescolare le uova con lo zucchero.\n\nCuocere in forno a 180 gradi per 30 minuti."} />
      </div>

      <div><Label hint="facoltativo">Descrizione</Label><textarea className="field" rows={2} value={d.description} onChange={(e) => set("description", e.target.value)} /></div>
      <div><Label hint="facoltativo">Fonte</Label><input className="field" inputMode="url" value={d.source} onChange={(e) => set("source", e.target.value)} placeholder="https://…" /></div>

      <div className="safe-b sticky bottom-20 z-20 flex gap-2 md:bottom-4">
        <button type="button" className="btn-soft bg-paper" onClick={() => nav(-1)}>Annulla</button>
        <button className="btn-primary flex-1 !text-lg"><Plus size={22} className="hidden" />{existing ? "Salva le modifiche" : "Salva la ricetta"}</button>
      </div>

      <CustomIngredientSheet open={custom !== null} name={custom ?? ""} onClose={() => setCustom(null)} onSave={addToDictionary} />
    </form>
  );
}
