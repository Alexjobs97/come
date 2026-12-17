// Edge Function: scarica una pagina web per conto dell'app (il browser non può per via del CORS).
// Solo per utenti loggati e presenti in "members". Blocca indirizzi interni (SSRF) e limita dimensioni/tempo.
// Deploy:  supabase functions deploy fetch-recipe     (vedi README)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const MAX_BYTES = 2_500_000;
const MAX_REDIRECTS = 4;

function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".") && !h.includes(":")) return true;
  const v4 = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (h.includes(":")) return true; // niente IPv6 letterali
  return false;
}

async function resolvesToPrivate(host: string): Promise<boolean> {
  try {
    const [a, aaaa] = await Promise.all([
      Deno.resolveDns(host, "A").catch(() => [] as string[]),
      Deno.resolveDns(host, "AAAA").catch(() => [] as string[]),
    ]);
    if (aaaa.length) return true; // per sicurezza: solo IPv4 pubblici
    return a.some((ip) => isPrivateHost(ip));
  } catch {
    return false;
  }
}

async function safeFetch(startUrl: string): Promise<{ html: string; url: string }> {
  let url = new URL(startUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!/^https?:$/.test(url.protocol)) throw new Error("Solo link http/https");
    if (url.username || url.password) throw new Error("Link non valido");
    if (isPrivateHost(url.hostname) || (await resolvesToPrivate(url.hostname))) throw new Error("Indirizzo non consentito");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12_000);
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "manual", signal: ctrl.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; RicettarioPersonale/1.0)",
          "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
          "Accept-Language": "it-IT,it;q=0.9,en;q=0.6",
        },
      });
    } finally { clearTimeout(timer); }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    if (!res.ok) throw new Error(`Il sito ha risposto ${res.status}`);
    const type = res.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml|text\/plain/i.test(type)) throw new Error("La pagina non è HTML");
    const reader = res.body?.getReader();
    if (!reader) throw new Error("Pagina vuota");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) { await reader.cancel(); break; }
      chunks.push(value);
    }
    const buf = new Uint8Array(size > MAX_BYTES ? MAX_BYTES : size);
    let off = 0;
    for (const c of chunks) { if (off + c.length > buf.length) break; buf.set(c, off); off += c.length; }
    const charset = type.match(/charset=([\w-]+)/i)?.[1] ?? "utf-8";
    let html: string;
    try { html = new TextDecoder(charset).decode(buf); } catch { html = new TextDecoder("utf-8").decode(buf); }
    return { html, url: url.toString() };
  }
  throw new Error("Troppi reindirizzamenti");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Metodo non consentito" }, 405);
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const supa = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: ok, error } = await supa.rpc("is_member");
    if (error || ok !== true) return json({ error: "Non autorizzato" }, 403);

    const { url } = await req.json();
    if (typeof url !== "string" || url.length > 2000) return json({ error: "Link mancante" }, 400);
    const page = await safeFetch(url);
    return json(page);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Errore" }, 502);
  }
});
