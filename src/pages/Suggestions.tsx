import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Camera, ChefHat, Clock, ShoppingBasket } from "lucide-react";
import { useStore } from "../store/store";
import { suggestRecipes, type RecipeMatch } from "../lib/pantry";
import { addRecipeToList } from "../lib/shopping";
import { totalTime } from "../lib/search";
import { courseStyle, onBlock } from "../theme";
import { Empty, fmtTime, useToast } from "../components/ui";

function Card({ m, onShop }: { m: RecipeMatch; onShop: () => void }) {
  const r = m.recipe;
  const st = courseStyle(r.course, r.title);
  const t = totalTime(r);
  return (
    <li className="overflow-hidden rounded-tile bg-panel">
      <Link to={`/r/${r.id}`} className={`flex items-end justify-between gap-4 p-4 ${st.bg} ${onBlock(st)}`}>
        <div>
          <h3 className="font-display text-2xl font-extrabold leading-tight">{r.title}</h3>
          {t ? <span className="mt-1 inline-flex items-center gap-1 text-sm font-bold opacity-80"><Clock size={14} />{fmtTime(t)}</span> : null}
        </div>
        <span className="font-display text-3xl font-extrabold tabular-nums" aria-label={`${Math.round(m.score * 100)} per cento degli ingredienti`}>{Math.round(m.score * 100)}%</span>
      </Link>
      <div className="space-y-3 p-4">
        {m.expiring.length > 0 && <p className="text-sm font-bold text-tomato">Usa ciò che sta per scadere: {m.expiring.join(", ")}</p>}
        {m.missingCount === 0 ? (
          <p className="font-semibold">Hai tutti gli ingredienti.</p>
        ) : (
          <>
            <p className="text-sm font-semibold text-muted">Ti {m.missingCount === 1 ? "manca" : "mancano"}:</p>
            <div className="flex flex-wrap gap-1.5">
              {m.missing.map((c) => <span key={c.ing.id} className={`chip !min-h-0 !py-1 text-sm ${c.status === "partial" ? "bg-tangerine/40" : "bg-tomato/25"}`}>{c.ing.name}{c.status === "partial" ? " (ne hai meno)" : ""}</span>)}
            </div>
            <button className="btn-soft !min-h-[40px] !py-2 text-sm" onClick={onShop}><ShoppingBasket size={17} />Aggiungi alla spesa</button>
          </>
        )}
      </div>
    </li>
  );
}

export default function Suggestions() {
  const { recipes, pantry, shopping, settings, index, saveMany } = useStore();
  const toast = useToast();
  const nav = useNavigate();
  const matches = useMemo(() => suggestRecipes(recipes, pantry, settings.staples, index), [recipes, pantry, settings.staples, index]);
  const ready = matches.filter((m) => m.missingCount === 0);
  const almost = matches.filter((m) => m.missingCount > 0 && m.missingCount <= 3);

  const shop = (m: RecipeMatch) => {
    const r = addRecipeToList(shopping, m.recipe, { skipPantry: true, pantry, staples: settings.staples, index });
    saveMany("shopping", r.changed);
    toast(`Aggiunti alla spesa: ${r.changed.length}`, { label: "Apri", run: () => nav("/spesa") });
  };

  if (!pantry.filter((p) => p.qty !== 0).length) {
    return (
      <Empty icon={<ChefHat size={30} />} title="Dimmi cosa hai in casa" text="Quando la dispensa ha qualcosa dentro, ti consiglio le ricette che puoi fare subito e quelle a cui manca poco.">
        <Link to="/dispensa" className="btn-primary"><Camera size={20} />Riempi la dispensa</Link>
      </Empty>
    );
  }
  if (!recipes.length) {
    return <Empty icon={<ChefHat size={30} />} title="Nessuna ricetta" text="Aggiungi qualche ricetta e potrò consigliarti cosa cucinare con quello che hai." ><Link to="/nuova" className="btn-primary">Aggiungi ricetta</Link></Empty>;
  }

  return (
    <div className="space-y-8">
      <h1 className="text-4xl font-bold">Cosa cucino</h1>
      {!matches.length && <p className="text-muted">Con quello che hai in dispensa non trovo ricette abbastanza vicine. Prova ad aggiungere altri ingredienti.</p>}
      {ready.length > 0 && (
        <section aria-labelledby="ready">
          <h2 id="ready" className="mb-3 text-2xl font-bold">Puoi farle adesso</h2>
          <ul className="grid gap-4 md:grid-cols-2">{ready.map((m) => <Card key={m.recipe.id} m={m} onShop={() => shop(m)} />)}</ul>
        </section>
      )}
      {almost.length > 0 && (
        <section aria-labelledby="almost">
          <h2 id="almost" className="mb-3 text-2xl font-bold">Ti manca poco</h2>
          <ul className="grid gap-4 md:grid-cols-2">{almost.map((m) => <Card key={m.recipe.id} m={m} onShop={() => shop(m)} />)}</ul>
        </section>
      )}
    </div>
  );
}
