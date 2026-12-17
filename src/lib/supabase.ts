import { createClient, type SupabaseClient, type Session } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, SYNC_AVAILABLE } from "../config";

let client: SupabaseClient | null = null;

export function supa(): SupabaseClient | null {
  if (!SYNC_AVAILABLE) return null;
  return (client ??= createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "ricettario-auth" },
    realtime: { params: { eventsPerSecond: 10 } },
  }));
}

export async function currentSession(): Promise<Session | null> {
  const c = supa();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  return data.session;
}

export async function signIn(email: string, password: string): Promise<string | null> {
  const c = supa();
  if (!c) return "Sincronizzazione non configurata";
  const { error } = await c.auth.signInWithPassword({ email: email.trim(), password });
  return error ? translateAuthError(error.message) : null;
}

export async function signUp(email: string, password: string): Promise<{ error: string | null; needsConfirm: boolean }> {
  const c = supa();
  if (!c) return { error: "Sincronizzazione non configurata", needsConfirm: false };
  const redirect = location.origin + location.pathname;
  const { data, error } = await c.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirect } });
  if (error) return { error: translateAuthError(error.message), needsConfirm: false };
  return { error: null, needsConfirm: !data.session };
}

export async function resetPassword(email: string): Promise<string | null> {
  const c = supa();
  if (!c) return "Sincronizzazione non configurata";
  const { error } = await c.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname });
  return error ? translateAuthError(error.message) : null;
}

export async function signOut(): Promise<void> {
  await supa()?.auth.signOut();
}

export function translateAuthError(m: string): string {
  const s = m.toLowerCase();
  if (s.includes("invalid login")) return "Email o password errate (o email non ancora confermata).";
  if (s.includes("email not confirmed")) return "Conferma prima l'email: ti è arrivato un link.";
  if (s.includes("already registered") || s.includes("already been registered")) return "Questa email è già registrata: accedi.";
  if (s.includes("password") && s.includes("6")) return "La password deve avere almeno 6 caratteri.";
  if (s.includes("rate limit") || s.includes("too many")) return "Troppi tentativi: riprova tra qualche minuto.";
  if (s.includes("signups not allowed")) return "Le registrazioni sono disattivate. Chiedi di essere aggiunto.";
  if (s.includes("fetch") || s.includes("network")) return "Nessuna connessione.";
  return m;
}
