import { useState } from "react";
import { ClipboardPaste, Link2, LoaderCircle } from "lucide-react";
import { extractRecipeFromHtml, type ImportedRecipe } from "../lib/importer";
import { parseRecipeText } from "../lib/parser";
import { fetchPageHtml, normalizeUrl } from "../lib/fetchPage";
import { imageUrlToJpeg } from "../lib/images";
import type { IngredientIndex } from "../lib/ingredients";
import { Segmented } from "./ui";

export interface ImportResult { draft: ImportedRecipe; image?: string | null; note?: string }

export function ImportPanel({ index, onImported }: { index: IngredientIndex; onImported: (r: ImportResult) => void }) {
  const [mode, setMode] = useState<"link" | "testo">("link");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fromLink(raw: string) {
    setBusy(true); setError(null);
    try {
      const { html, url: finalUrl } = await fetchPageHtml(raw);
      const draft = extractRecipeFromHtml(html, finalUrl, index);
      if (!draft.ingredients.length && !draft.steps.length) throw new Error("Nella pagina non trovo né ingredienti né passaggi. Copia il testo della ricetta e incollalo nella scheda «Incolla testo».");
      const image = draft.imageUrl ? await imageUrlToJpeg(draft.imageUrl) : null;
      onImported({
        draft, image,
        note: draft.method === "testo" ? "La pagina non ha dati strutturati: ho ricostruito la ricetta dal testo. Controlla bene ingredienti e passaggi." : undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Importazione non riuscita.");
    } finally { setBusy(false); }
  }

  async function fromText() {
    const t = text.trim();
    if (!t) return;
    // se hanno incollato solo un indirizzo, lo scarico
    if (!t.includes("\n") && normalizeUrl(t) && /^https?:\/\/\S+$/i.test(t)) { setMode("link"); setUrl(t); return fromLink(t); }
    const d = parseRecipeText(t, index);
    if (!d.ingredients.length && !d.steps.length) { setError("Non riconosco né ingredienti né passaggi. Scrivi un ingrediente per riga, con la quantità."); return; }
    setError(null);
    onImported({ draft: { ...d, keywords: [], method: "testo" }, note: "Ho interpretato il testo: controlla che titolo, dosi e ingredienti siano giusti." });
  }

  return (
    <section className="rounded-blob bg-lemon p-5 on-block md:p-6" aria-label="Importa una ricetta">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-extrabold">Parti da una ricetta già scritta</h2>
        <Segmented value={mode} onChange={(m) => { setMode(m); setError(null); }} options={[{ value: "link", label: "Da link" }, { value: "testo", label: "Incolla testo" }]} />
      </div>
      {mode === "link" ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Link2 size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 opacity-60" />
            <input className="field !border-block-ink/20 pl-12" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="giallozafferano.it/ricetta…" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (url.trim() && !busy) void fromLink(url); } }} aria-label="Indirizzo della ricetta" />
          </div>
          <button type="button" className="btn-ink" onClick={() => void fromLink(url)} disabled={busy || !url.trim()}>{busy ? <LoaderCircle size={20} className="animate-spin" /> : null}Importa</button>
        </div>
      ) : (
        <div className="space-y-2">
          <textarea className="field !border-block-ink/20 min-h-[9rem]" value={text} onChange={(e) => setText(e.target.value)} aria-label="Testo della ricetta"
            placeholder={"Incolla qui titolo, ingredienti e preparazione copiati da un sito, da un PDF o da un messaggio."} />
          <button type="button" className="btn-ink" onClick={() => void fromText()} disabled={busy || !text.trim()}><ClipboardPaste size={20} />Interpreta il testo</button>
        </div>
      )}
      {busy && <p className="mt-3 text-sm font-semibold" role="status">Sto leggendo la pagina…</p>}
      {error && <p role="alert" className="mt-3 rounded-2xl bg-block-ink px-4 py-3 text-sm font-semibold text-white">{error}</p>}
      <p className="mt-3 text-sm font-medium opacity-80">Funziona con quasi tutti i siti di cucina. Dopo l'importazione puoi correggere ogni campo.</p>
    </section>
  );
}
