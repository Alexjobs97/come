import type { Nutrients, Recipe } from "../types";
import { formatQuantity, scaleIngredient } from "./quantity";
import { totalTime } from "./search";

export interface ShareOptions {
  /** porzioni scelte; se omesso usa quelle base */
  servings?: number;
  notes?: boolean;
  format?: "markdown" | "text";
}

const fmtMin = (m?: number) => {
  if (!m) return "";
  const h = Math.floor(m / 60), r = Math.round(m % 60);
  return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`;
};

/** Ricetta → Markdown (o testo semplice) pronta da incollare in chat, note o e-mail. */
export function recipeToText(r: Recipe, opts: ShareOptions = {}): string {
  const md = (opts.format ?? "markdown") === "markdown";
  const servings = opts.servings ?? r.servings;
  const factor = r.servings ? servings / r.servings : 1;
  const H1 = (s: string) => (md ? `# ${s}` : s.toUpperCase());
  const H2 = (s: string) => (md ? `## ${s}` : `\n${s.toUpperCase()}`);
  const B = (s: string) => (md ? `- ${s}` : `• ${s}`);
  const out: string[] = [H1(r.title)];
  const meta: string[] = [];
  meta.push(`${servings} ${r.servingsLabel ?? "persone"}`);
  const t = totalTime(r);
  if (t) meta.push(fmtMin(t));
  meta.push(r.difficulty);
  if (r.cuisine) meta.push(r.cuisine);
  if (r.course) meta.push(r.course);
  out.push(meta.join(" · "));
  if (r.tags.length) out.push(r.tags.map((x) => (md ? `#${x.replace(/\s+/g, "-")}` : x)).join(md ? " " : ", "));
  if (r.description) out.push("", r.description);

  out.push(H2("Ingredienti"));
  let group: string | undefined = undefined;
  for (const ing of r.ingredients) {
    if (ing.group !== group) { group = ing.group; if (group) out.push(md ? `**${group}**` : `${group}:`); }
    const { qty, unit } = scaleIngredient(ing, factor);
    const q = formatQuantity(qty, unit);
    out.push(B(`${q} ${ing.name}${ing.note ? `, ${ing.note}` : ""}${ing.optional ? " (facoltativo)" : ""}`.replace(/\s+/g, " ").trim()));
  }

  out.push(H2("Preparazione"));
  r.steps.forEach((s, i) => out.push(`${i + 1}. ${s.text}`));

  if (opts.notes !== false && r.notes.length) {
    out.push(H2("Note"));
    for (const n of r.notes) out.push(B(n.text));
  }
  if (r.source) out.push("", `Fonte: ${r.source}`);
  return out.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
}

/** Testo per condividere la lista della spesa. */
export function listToText(items: Array<{ name: string; qty: number | null; unit: import("../types").Unit; checked: boolean }>, md = true): string {
  const lines = items.filter((i) => !i.checked).map((i) => {
    const q = i.qty === null ? "" : formatQuantity(i.qty, i.unit) + " ";
    return md ? `- [ ] ${q}${i.name}` : `• ${q}${i.name}`;
  });
  return (md ? "# Lista della spesa\n\n" : "LISTA DELLA SPESA\n\n") + lines.join("\n") + "\n";
}

export const nutrientsLine = (n: Nutrients) =>
  `${Math.round(n.kcal)} kcal · grassi ${Math.round(n.fat)} g · carboidrati ${Math.round(n.carbs)} g · proteine ${Math.round(n.protein)} g`;
