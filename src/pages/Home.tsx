import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChefHat, Plus, Star, Timer, Sprout, Gauge } from "lucide-react";
import { useStore } from "../store/store";
import { searchRecipes, isQuick, buildDoc } from "../lib/search";
import { RecipeTile } from "../components/RecipeTile";
import { SearchBox } from "../components/SearchBox";
import { Empty, useToast } from "../components/ui";
import { COURSE_PLURAL, courseStyle } from "../theme";
import { makeSamples } from "../data/samples";

export default function Home() {
  const { recipes, getImage, index, saveMany } = useStore();
  const toast = useToast();
  const nav = useNavigate();
  const [q, setQ] = useState(() => {
    // arrivo da un tag cliccato nella pagina di una ricetta
    try { const v = sessionStorage.getItem("ricettario-q"); if (v) { sessionStorage.removeItem("ricettario-q"); return v; } } catch { /* ok */ }
    return "";
  });
  const [course, setCourse] = useState<string | null>(null);
  const [quick, setQuick] = useState(false);
  const [easy, setEasy] = useState(false);
  const [fav, setFav] = useState(false);
  const [veg, setVeg] = useState(false);

  // le portate presenti davvero nel ricettario, con il conteggio
  const courses = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of recipes) if (r.course) m.set(r.course, (m.get(r.course) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [recipes]);

  const shown = useMemo(() => {
    let list = searchRecipes(recipes, q, index);
    if (course) list = list.filter((r) => r.course === course);
    if (quick) list = list.filter(isQuick);
    if (easy) list = list.filter((r) => r.difficulty === "facile");
    if (fav) list = list.filter((r) => r.favorite);
    if (veg) list = list.filter((r) => buildDoc(r, index).all.includes("vegetariano"));
    return list;
  }, [recipes, q, course, quick, easy, fav, veg, index]);

  const filtering = !!(q.trim() || course || quick || easy || fav || veg);

  if (!recipes.length) {
    return (
      <Empty icon={<ChefHat size={30} />} title="Il ricettario è vuoto" text="Aggiungi la prima ricetta incollando il testo o il link di un sito, oppure provalo con otto ricette di esempio.">
        <button className="btn-primary" onClick={() => nav("/nuova")}><Plus size={20} />Aggiungi ricetta</button>
        <button className="btn-soft" onClick={() => { saveMany("recipe", makeSamples(index)); toast("Aggiunte 8 ricette di esempio"); }}>Carica gli esempi</button>
      </Empty>
    );
  }

  const Toggle = ({ on, set, icon: Icon, label }: { on: boolean; set: (v: boolean) => void; icon: typeof Star; label: string }) => (
    <button className={`chip border-2 ${on ? "border-ink bg-ink text-paper" : "border-line"}`} aria-pressed={on} onClick={() => set(!on)}><Icon size={15} />{label}</button>
  );

  return (
    <div className="space-y-5">
      <SearchBox value={q} onChange={setQ} />

      <div className="noscroll -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0" aria-label="Filtri">
        <Toggle on={quick} set={setQuick} icon={Timer} label="Sotto i 30 min" />
        <Toggle on={easy} set={setEasy} icon={Gauge} label="Facili" />
        <Toggle on={veg} set={setVeg} icon={Sprout} label="Vegetariane" />
        <Toggle on={fav} set={setFav} icon={Star} label="Preferite" />
        <span className="mx-1 w-px shrink-0 bg-line" />
        {courses.map(([c, n]) => {
          const st = courseStyle(c);
          const on = course === c;
          return (
            <button key={c} aria-pressed={on} onClick={() => setCourse(on ? null : c)}
              className={`chip on-block ${st.dark ? "!text-white" : ""} ${st.bg} ${on ? "ring-[3px] ring-ink" : ""}`}>
              {COURSE_PLURAL[c] ?? c}<span className="opacity-60">{n}</span>
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <Empty icon={<ChefHat size={30} />} title="Nessuna ricetta trovata" text="Prova a togliere un filtro o a cambiare le parole della ricerca.">
          <button className="btn-soft" onClick={() => { setQ(""); setCourse(null); setQuick(false); setEasy(false); setFav(false); setVeg(false); }}>Azzera i filtri</button>
        </Empty>
      ) : (
        <>
          <p className="px-1 text-sm font-semibold text-muted">{shown.length === 1 ? "1 ricetta" : `${shown.length} ricette`}</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
            {shown.map((r, i) => <RecipeTile key={r.id} r={r} image={getImage(r.imageId)} big={i === 0 && !filtering && shown.length > 4} />)}
          </div>
        </>
      )}
    </div>
  );
}
