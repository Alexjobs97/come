import type { IngredientInfo } from "../types";
import { BASE } from "./ing-base";
import { PROTEIN } from "./ing-protein";
import { VEG } from "./ing-veg";
import { PANTRY } from "./ing-pantry";

/** Dizionario ingredienti integrato (valori medi per 100 g/ml, tabelle CREA/USDA arrotondate). */
export const INGREDIENTS: IngredientInfo[] = [...BASE, ...PROTEIN, ...VEG, ...PANTRY];
