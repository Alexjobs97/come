/**
 * Configurazione Supabase.
 * La "anon/publishable key" è fatta per stare nel codice del browser: la sicurezza vera
 * è data dal login + dalle policy RLS definite in supabase/schema.sql (solo i membri
 * della tua "cucina" possono leggere/scrivere i dati).
 *
 * Incolla qui l'URL e la chiave del TUO progetto Supabase (vedi README), oppure impostale come
 * variabili del repository GitHub (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).
 * Finché sono vuote l'app funziona solo su questo dispositivo, senza sincronizzazione.
 */
export const SUPABASE_URL: string =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";

export const SUPABASE_ANON_KEY: string =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "";

export const SYNC_AVAILABLE = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** Nome della funzione Edge che scarica le pagine web (import da URL). */
export const FETCH_RECIPE_FUNCTION = "fetch-recipe";

export const APP_NAME = "Ricettario";
