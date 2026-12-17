import { useMemo, useState } from "react";
import { Copy, Share2 } from "lucide-react";
import type { Recipe } from "../types";
import { recipeToText } from "../lib/share";
import { Segmented, Sheet, useToast } from "./ui";

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch { return false; }
  }
}

export function ShareSheet({ recipe, servings, open, onClose }: { recipe: Recipe; servings: number; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [format, setFormat] = useState<"markdown" | "text">("markdown");
  const [notes, setNotes] = useState(true);
  const text = useMemo(() => recipeToText(recipe, { servings: Math.round(servings * 10) / 10, notes, format }), [recipe, servings, notes, format]);
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <Sheet open={open} onClose={onClose} title="Condividi la ricetta" tall>
      <div className="flex h-full flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented value={format} onChange={setFormat} options={[{ value: "markdown", label: "Markdown" }, { value: "text", label: "Testo" }]} />
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="h-5 w-5 accent-ink" checked={notes} onChange={(e) => setNotes(e.target.checked)} />Includi le note
          </label>
        </div>
        <textarea readOnly value={text} className="min-h-0 flex-1 resize-none rounded-2xl border-2 border-line bg-panel p-4 font-mono text-[13px] leading-relaxed" aria-label="Anteprima" />
        <div className="flex gap-2">
          <button className="btn-primary flex-1" onClick={async () => { toast((await copyText(text)) ? "Ricetta copiata negli appunti" : "Non riesco a copiare: seleziona il testo a mano"); }}>
            <Copy size={19} />Copia
          </button>
          {canShare && (
            <button className="btn-soft" onClick={() => navigator.share({ title: recipe.title, text }).catch(() => {})}><Share2 size={19} />Invia</button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
