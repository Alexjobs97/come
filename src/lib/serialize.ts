import type { Ingredient, Step } from "../types";
import { formatQuantity } from "./quantity";
import { uid } from "./text";

/** Ingredienti → testo modificabile, una riga ciascuno, con intestazioni di gruppo ("Per la crema:"). */
export function ingredientsToText(list: Ingredient[]): string {
  const out: string[] = [];
  let group: string | undefined;
  for (const i of list) {
    if (i.group !== group) { group = i.group; if (group) out.push(`${group}:`); }
    const q = i.qty === null ? "" : formatQuantity(i.qty, i.unit);
    const head = q ? `${q} ${i.name}` : `${i.name} q.b.`;
    const tail = [i.note, i.optional ? "facoltativo" : ""].filter(Boolean).join(", ");
    out.push(tail ? `${head}, ${tail}` : head);
  }
  return out.join("\n");
}

export const stepsToText = (steps: Step[]): string => steps.map((s) => s.text).join("\n\n");

/** Testo → passaggi: un paragrafo (o una riga numerata) per passaggio. Mantiene gli id dei passaggi invariati. */
export function textToSteps(text: string, previous: Step[] = []): Step[] {
  const blocks = text.split(/\n\s*\n/).map((b) => b.replace(/^\s*(?:passo\s*)?\d+\s*[.):\-–]\s*/i, "").replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
  const byText = new Map(previous.map((s) => [s.text, s]));
  return blocks.map((t) => byText.get(t) ?? { id: uid(), text: t });
}
