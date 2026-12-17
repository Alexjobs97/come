import { useState } from "react";
import { CircleHelp, Search, X } from "lucide-react";
import { describeQuery, parseQuery } from "../lib/search";
import { Sheet } from "./ui";

const EXAMPLES = [
  { q: "pasta o riso, patate, no carne", what: "(pasta O riso) E patate E NON carne" },
  { q: "dolce senza glutine", what: "i dolci senza ingredienti con glutine" },
  { q: "pomodori pelati, tonno", what: "devono esserci entrambi" },
  { q: "giapponese e veloce", what: "cucina giapponese sotto i 30 minuti" },
  { q: "vegetariano, (uova o formaggio)", what: "senza carne e pesce, con uova o formaggio" },
];

export function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [help, setHelp] = useState(false);
  const ast = value.trim() ? parseQuery(value) : null;
  const text = describeQuery(ast);
  const logical = ast && ast.t !== "term";
  return (
    <div>
      <div className="relative">
        <Search size={22} className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search" inputMode="search" enterKeyHint="search" value={value} onChange={(e) => onChange(e.target.value)}
          placeholder="Nome, ingrediente o tag"
          aria-label="Cerca ricette"
          className="h-16 w-full rounded-full border-2 border-ink bg-panel pl-14 pr-24 font-display text-[19px] font-semibold outline-none placeholder:font-sans placeholder:font-medium focus:ring-4 focus:ring-ink/10 [&::-webkit-search-cancel-button]:hidden"
        />
        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center">
          {value && <button className="iconbtn" aria-label="Svuota la ricerca" onClick={() => onChange("")}><X size={20} /></button>}
          <button className="iconbtn" aria-label="Come funziona la ricerca" onClick={() => setHelp(true)}><CircleHelp size={21} /></button>
        </div>
      </div>
      {logical && (
        <p className="mt-2.5 px-2 font-display text-[17px] font-semibold" aria-live="polite">
          <span className="rounded-lg bg-lemon px-2 py-0.5 on-block">{text}</span>
        </p>
      )}
      <Sheet open={help} onClose={() => setHelp(false)} title="Cercare con E, O, NON">
        <p className="mb-4 text-muted">Scrivi come parli. Le virgole e la parola «e» uniscono, «o» dà alternative, «no» o «senza» escludono. Le parentesi raggruppano.</p>
        <ul className="divide-y divide-line">
          {EXAMPLES.map((e) => (
            <li key={e.q}>
              <button className="w-full py-3 text-left" onClick={() => { onChange(e.q); setHelp(false); }}>
                <span className="block font-display text-lg font-bold">{e.q}</span>
                <span className="text-sm text-muted">{e.what}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">Cerco nel titolo, negli ingredienti, nei tag, nella cucina e nella portata. «No carne» esclude anche ingredienti come pancetta o salsiccia; «senza glutine» o «senza latticini» funzionano allo stesso modo.</p>
      </Sheet>
    </div>
  );
}
