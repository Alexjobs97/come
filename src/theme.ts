import {
  Cake, CookingPot, Croissant, Fish, GlassWater, Pizza, Salad, Sandwich, Soup, Utensils, Wheat, Beef, Coffee, Droplets, Cookie, type LucideIcon,
} from "lucide-react";

/** Ogni portata ha il suo colore: lo ritrovi nei blocchi della lista e nella pagina della ricetta. */
export interface CourseStyle { bg: string; icon: LucideIcon; dark?: boolean }

// classi scritte per intero così Tailwind le vede
const S: Record<string, CourseStyle> = {
  primo: { bg: "bg-lemon", icon: Wheat },
  secondo: { bg: "bg-tomato", icon: Beef },
  contorno: { bg: "bg-basil", icon: Salad },
  dolce: { bg: "bg-bubble", icon: Cake },
  zuppa: { bg: "bg-tangerine", icon: Soup },
  antipasto: { bg: "bg-peri", icon: Sandwich },
  lievitato: { bg: "bg-lilac", icon: Pizza },
  "piatto unico": { bg: "bg-ocean", icon: CookingPot, dark: true },
  salsa: { bg: "bg-lime", icon: Droplets },
  colazione: { bg: "bg-mint", icon: Croissant },
  bevanda: { bg: "bg-peri", icon: GlassWater },
  snack: { bg: "bg-lemon", icon: Cookie },
  pesce: { bg: "bg-mint", icon: Fish },
  caffe: { bg: "bg-tangerine", icon: Coffee },
};
const FALLBACK: CourseStyle[] = [
  { bg: "bg-peri", icon: Utensils }, { bg: "bg-mint", icon: Utensils }, { bg: "bg-lime", icon: Utensils },
  { bg: "bg-lilac", icon: Utensils }, { bg: "bg-bubble", icon: Utensils }, { bg: "bg-lemon", icon: Utensils },
];

const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };

export function courseStyle(course: string | undefined, seed = ""): CourseStyle {
  if (course && S[course]) return S[course];
  return FALLBACK[hash(seed || course || "x") % FALLBACK.length];
}

/** Testo sopra il blocco: inchiostro scuro ovunque tranne sul blu. */
export const onBlock = (s: CourseStyle) => (s.dark ? "text-white" : "text-block-ink");

export const DIFFICULTY_LABEL = { facile: "Facile", media: "Media", difficile: "Difficile" } as const;
export const DIFFICULTY_DOTS = { facile: 1, media: 2, difficile: 3 } as const;

export const COURSE_FILTERS = ["antipasto", "primo", "secondo", "contorno", "piatto unico", "zuppa", "lievitato", "dolce", "salsa", "colazione"] as const;
export const COURSE_PLURAL: Record<string, string> = {
  antipasto: "Antipasti", primo: "Primi", secondo: "Secondi", contorno: "Contorni", "piatto unico": "Piatti unici",
  zuppa: "Zuppe", lievitato: "Lievitati", dolce: "Dolci", salsa: "Salse", colazione: "Colazione", bevanda: "Bevande", snack: "Snack",
};
