import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChefHat, Clock, CookingPot, Flame, Pencil, Share2, ShoppingBasket, Star, Trash2, Utensils, X } from "lucide-react";
import { useStore } from "../store/store";
import { courseStyle, onBlock, DIFFICULTY_DOTS, DIFFICULTY_LABEL } from "../theme";
import { totalTime } from "../lib/search";
import { matchRecipe, consumeForRecipe, DEFAULT_STAPLES } from "../lib/pantry";
import { addRecipeToList } from "../lib/shopping";
import { uid } from "../lib/text";
import { IngredientList } from "../components/IngredientList";
import { NutritionPanel } from "../components/NutritionPanel";
import { ShareSheet } from "../components/ShareSheet";
import { Dots } from "../components/RecipeTile";
import { Sheet, Stepper, fmtDate, fmtTime, useConfirm, useToast } from "../components/ui";

export default function RecipeView() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { recipes, pantry, shopping, settings, index, getImage, save, saveMany, remove } = useStore();
  const recipe = recipes.find((r) => r.id === id);
  const [factor, setFactor] = useState(1);
  const [limitId, setLimitId] = useState<string | null>(null);
  const [share, setShare] = useState(false);
  const [shop, setShop] = useState(false);
  const [skipPantry, setSkipPantry] = useState(true);
  const [note, setNote] = useState("");
  const confirm = useConfirm();

  const staples = settings.staples ?? DEFAULT_STAPLES;
  const match = useMemo(() => (recipe && pantry.length ? matchRecipe(recipe, pantry, staples, factor, index) : null), [recipe, pantry, staples, factor, index]);
  const checks = useMemo(() => new Map(match?.checks.map((c) => [c.ing.id, c])), [match]);

  if (!recipe) {
    return (
      <div className="py-16">
        <h1 className="text-3xl font-bold">Ricetta non trovata</h1>
        <p className="mt-2 text-muted">Potrebbe essere stata eliminata da un altro dispositivo.</p>
        <Link to="/" className="btn-primary mt-5">Torna alle ricette</Link>
      </div>
    );
  }

  const st = courseStyle(recipe.course, recipe.title);
  const fg = onBlock(st);
  const img = getImage(recipe.imageId);
  const servings = recipe.servings * factor;
  const servingsText = Number.isInteger(Math.round(servings * 10) / 10) ? String(Math.round(servings)) : String(Math.round(servings * 10) / 10).replace(".", ",");
  const t = totalTime(recipe);
  const scaled = Math.abs(factor - 1) > 0.001;

  const setServings = (n: number) => { setFactor(n / recipe.servings); setLimitId(null); };

  const addToShopping = () => {
    const r = addRecipeToList(shopping, recipe, { factor, skipPantry: skipPantry && pantry.length > 0, pantry, staples, index });
    saveMany("shopping", r.changed);
    setShop(false);
    toast(r.changed.length ? `Aggiunti alla spesa: ${r.changed.length} ingredienti` : "Hai già tutto in dispensa", r.changed.length ? { label: "Apri", run: () => nav("/spesa") } : undefined);
  };

  const cooked = () => {
    const res = consumeForRecipe(recipe, factor, pantry, staples, index);
    if (res.updated.length) saveMany("pantry", res.updated);
    save("recipe", { ...recipe, cookedCount: (recipe.cookedCount ?? 0) + 1, lastCookedAt: Date.now() });
    const done = [...res.finished, ...res.low];
    if (done.length) {
      toast(`Quasi finiti: ${done.map((d) => d.name).join(", ")}`, {
        label: "Alla spesa",
        run: () => {
          const names = new Set(done.map((d) => d.id));
          const items = done.filter((d) => names.has(d.id)).map((d) => ({ id: uid(), name: d.name, ref: d.ref, qty: d.minQty ?? null, unit: d.unit, checked: false, updatedAt: Date.now() }));
          saveMany("shopping", items);
        },
      });
    } else toast(res.updated.length ? "Dispensa aggiornata" : "Segnata come cucinata");
  };

  const addNote = () => {
    if (!note.trim()) return;
    save("recipe", { ...recipe, notes: [{ id: uid(), text: note.trim(), at: Date.now() }, ...recipe.notes] });
    setNote("");
  };

  return (
    <article className="pb-6">
      <header className={`relative overflow-hidden rounded-blob ${st.bg} ${fg}`}>
        {img && <img src={img} alt="" className="h-52 w-full object-cover md:h-72" />}
        <st.icon aria-hidden size={200} strokeWidth={1.25} className="absolute -right-8 -top-6 opacity-[.14]" />
        <div className="relative p-5 md:p-8">
          <div className="mb-8 flex items-center justify-between">
            <button className="iconbtn -ml-2" aria-label="Indietro" onClick={() => (window.history.length > 1 ? nav(-1) : nav("/"))}><ArrowLeft size={24} /></button>
            <div className="flex">
              <button className="iconbtn" aria-label={recipe.favorite ? "Togli dai preferiti" : "Aggiungi ai preferiti"} aria-pressed={!!recipe.favorite} onClick={() => save("recipe", { ...recipe, favorite: !recipe.favorite })}>
                <Star size={24} fill={recipe.favorite ? "currentColor" : "none"} />
              </button>
              <Link to={`/modifica/${recipe.id}`} className="iconbtn" aria-label="Modifica"><Pencil size={22} /></Link>
              <button className="iconbtn" aria-label="Condividi" onClick={() => setShare(true)}><Share2 size={22} /></button>
            </div>
          </div>
          <h1 className="max-w-3xl font-display text-[40px] font-extrabold leading-[.98] md:text-[64px]">{recipe.title}</h1>
          {recipe.description && <p className="mt-3 max-w-2xl text-[17px] font-medium opacity-85">{recipe.description}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 font-bold">
            {t ? <span className="inline-flex items-center gap-1.5"><Clock size={18} />{fmtTime(t)}</span> : null}
            {recipe.prepMin ? <span className="inline-flex items-center gap-1.5 opacity-80"><Utensils size={17} />Prep {fmtTime(recipe.prepMin)}</span> : null}
            {recipe.cookMin ? <span className="inline-flex items-center gap-1.5 opacity-80"><Flame size={17} />Cottura {fmtTime(recipe.cookMin)}</span> : null}
            <span className="inline-flex items-center gap-2"><Dots n={DIFFICULTY_DOTS[recipe.difficulty]} />{DIFFICULTY_LABEL[recipe.difficulty]}</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {[recipe.cuisine, recipe.course, ...recipe.tags].filter(Boolean).map((tag) => (
              <Link key={tag} to="/" onClick={() => sessionStorage.setItem("ricettario-q", tag!)} className="chip bg-block-ink/[.12]">{tag}</Link>
            ))}
          </div>
        </div>
      </header>

      <div className="mt-4 flex flex-wrap gap-2.5">
        <Link to={`/cucina/${recipe.id}?f=${factor}`} className="btn-ink flex-1 !text-lg md:flex-none md:px-8"><ChefHat size={22} />Cucina ora</Link>
        <button className="btn-soft" onClick={() => setShop(true)}><ShoppingBasket size={20} />Alla spesa</button>
        <button className="btn-soft" onClick={() => confirm.ask(`Tolgo dalla dispensa gli ingredienti usati per ${servingsText} porzioni e segno la ricetta come cucinata.`, "Fatto", cooked)}><CookingPot size={20} />L'ho cucinata</button>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-labelledby="ing" className="lg:sticky lg:top-6 lg:self-start">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 id="ing" className="text-3xl font-bold">Ingredienti</h2>
            <div className="flex items-center gap-2">
              <Stepper label="Porzioni" value={Math.max(1, Math.round(servings))} onChange={setServings} max={60} />
              <span className="text-sm font-semibold text-muted">{recipe.servingsLabel ?? "persone"}</span>
            </div>
          </div>
          {(scaled || limitId) && (
            <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-lemon px-4 py-2.5 text-sm font-bold on-block">
              <span>{limitId ? `Dosi adattate a ${servingsText} ${recipe.servingsLabel ?? "persone"}` : `Dosi originali per ${recipe.servings}`}</span>
              <button className="underline underline-offset-4" onClick={() => { setFactor(1); setLimitId(null); }}>Ripristina</button>
            </div>
          )}
          <p className="mb-2 text-sm text-muted">Tocca una quantità se hai meno (o più) di quanto serve: adatto il resto.</p>
          <IngredientList ingredients={recipe.ingredients} factor={factor} limitId={limitId} checks={checks} onLimit={(iid, f) => { setFactor(f); setLimitId(iid); }} />
          {match && match.missingCount > 0 && (
            <p className="mt-4 rounded-2xl bg-ink/[.06] px-4 py-3 text-sm font-semibold">
              In dispensa ti {match.missingCount === 1 ? "manca 1 ingrediente" : `mancano ${match.missingCount} ingredienti`}: {match.missing.map((m) => m.ing.name).join(", ")}.
            </p>
          )}
          {match && match.missingCount === 0 && <p className="mt-4 rounded-2xl bg-basil/30 px-4 py-3 text-sm font-semibold">Hai tutto quello che serve.</p>}
        </section>

        <div className="space-y-10">
          <section aria-labelledby="prep">
            <h2 id="prep" className="mb-3 text-3xl font-bold">Preparazione</h2>
            <ol className="space-y-5">
              {recipe.steps.map((s, i) => (
                <li key={s.id} className="flex gap-4">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-lg font-extrabold ${st.bg} ${fg}`}>{i + 1}</span>
                  <p className="max-w-[62ch] pt-0.5 text-[17px] leading-relaxed">{s.text}</p>
                </li>
              ))}
              {!recipe.steps.length && <li className="text-muted">Nessun passaggio scritto.</li>}
            </ol>
          </section>

          <section aria-labelledby="nut">
            <h2 id="nut" className="mb-3 text-3xl font-bold">Valori nutrizionali</h2>
            <NutritionPanel recipe={recipe} index={index} />
          </section>

          <section aria-labelledby="notes">
            <h2 id="notes" className="mb-3 text-3xl font-bold">Note per la prossima volta</h2>
            <div className="flex gap-2">
              <textarea className="field min-h-[3.5rem] flex-1" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Meno sale, 5 minuti in più di forno…" aria-label="Nuova nota" />
              <button className="btn-ink self-end" onClick={addNote} disabled={!note.trim()}>Aggiungi</button>
            </div>
            <ul className="mt-3 divide-y divide-line">
              {recipe.notes.map((n) => (
                <li key={n.id} className="flex items-start gap-3 py-3">
                  <div className="flex-1"><p className="whitespace-pre-wrap">{n.text}</p><span className="text-xs text-muted">{fmtDate(n.at)}</span></div>
                  <button className="iconbtn -my-1" aria-label="Elimina nota" onClick={() => save("recipe", { ...recipe, notes: recipe.notes.filter((x) => x.id !== n.id) })}><X size={18} /></button>
                </li>
              ))}
            </ul>
          </section>

          <footer className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
            {recipe.cookedCount ? <span>Cucinata {recipe.cookedCount} {recipe.cookedCount === 1 ? "volta" : "volte"}, l'ultima il {fmtDate(recipe.lastCookedAt)}</span> : null}
            {recipe.source && <a className="underline underline-offset-4" href={recipe.source} target="_blank" rel="noreferrer noopener">Fonte originale</a>}
            <button className="inline-flex items-center gap-1.5 font-semibold text-tomato" onClick={() => confirm.ask("La ricetta sparirà anche dagli altri dispositivi.", "Elimina", () => { remove("recipe", recipe.id); nav("/"); toast("Ricetta eliminata"); })}>
              <Trash2 size={16} />Elimina ricetta
            </button>
          </footer>
        </div>
      </div>

      <ShareSheet recipe={recipe} servings={servings} open={share} onClose={() => setShare(false)} />
      <Sheet open={shop} onClose={() => setShop(false)} title="Aggiungi alla spesa">
        <p className="mb-4 text-muted">Metto in lista gli ingredienti per {servingsText} {recipe.servingsLabel ?? "persone"}. Quelli uguali a ciò che c'è già in lista si sommano.</p>
        {pantry.length > 0 && (
          <label className="mb-5 flex items-center gap-3 font-semibold">
            <input type="checkbox" className="h-5 w-5 accent-ink" checked={skipPantry} onChange={(e) => setSkipPantry(e.target.checked)} />
            Salta quello che ho già in dispensa
          </label>
        )}
        <button className="btn-primary w-full" onClick={addToShopping}>Aggiungi alla lista</button>
      </Sheet>
      {confirm.node}
    </article>
  );
}
