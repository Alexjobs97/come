import { useRef, useState } from "react";
import { Cloud, CloudOff, Download, KeyRound, LogOut, Plus, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { useStore } from "../store/store";
import { SYNC_AVAILABLE } from "../config";
import { signOut } from "../lib/supabase";
import { loadAll } from "../lib/db";
import { DEFAULT_STAPLES } from "../lib/pantry";
import { keyOf } from "../lib/pantry";
import { capitalize } from "../lib/text";
import type { EntityKind, IngredientInfo } from "../types";
import { CustomIngredientSheet } from "../components/CustomIngredientSheet";
import { Segmented, useConfirm, useToast } from "../components/ui";

type Theme = "auto" | "light" | "dark";
const readTheme = (): Theme => { try { const t = localStorage.getItem("ricettario-theme"); return t === "light" || t === "dark" ? t : "auto"; } catch { return "auto"; } };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 border-t-2 border-line pt-6">
      <h2 className="text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

const KINDS: EntityKind[] = ["recipe", "pantry", "shopping", "image", "settings"];

export default function SettingsPage({ onSignedOutLocal }: { onSignedOutLocal: () => void }) {
  const { settings, updateSettings, index, sync, recipes, saveMany } = useStore();
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [stapleText, setStapleText] = useState("");
  const [keyText, setKeyText] = useState(settings.geminiKey ?? "");
  const [customOpen, setCustomOpen] = useState(false);

  const applyTheme = (t: Theme) => {
    setTheme(t);
    try { t === "auto" ? localStorage.removeItem("ricettario-theme") : localStorage.setItem("ricettario-theme", t); } catch { /* ok */ }
    if (t === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", t);
  };

  const stapleName = (s: string) => index.get(s)?.name ?? s;
  const addStaple = (name: string) => {
    const n = name.trim().toLowerCase();
    if (!n) return;
    const key = keyOf({ name: n }, index);
    if (!settings.staples.includes(key)) updateSettings({ staples: [...settings.staples, key] });
    setStapleText("");
  };
  const stapleSug = stapleText.trim() ? index.suggest(stapleText, 4) : [];

  const saveKey = () => {
    const k = keyText.trim();
    updateSettings({ geminiKey: k || undefined });
    try { localStorage.removeItem("ricettario-gemini-model"); } catch { /* ok */ }
    toast(k ? "Chiave salvata" : "Chiave rimossa");
  };

  const exportBackup = async () => {
    const rows = (await loadAll()).filter((r) => !r.deleted);
    const payload = { app: "ricettario", version: 1, exportedAt: new Date().toISOString(), rows: rows.map((r) => ({ kind: r.kind, id: r.id, data: r.data })) };
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `ricettario-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(`Backup salvato: ${rows.length} elementi`);
  };

  const importBackup = async (file: File) => {
    try {
      const j = JSON.parse(await file.text());
      if (j?.app !== "ricettario" || !Array.isArray(j.rows)) throw new Error("formato");
      const by: Partial<Record<EntityKind, unknown[]>> = {};
      for (const r of j.rows) {
        if (!KINDS.includes(r?.kind) || !r.data || typeof r.data.id !== "string") continue;
        (by[r.kind as EntityKind] ??= []).push(r.data);
      }
      let n = 0;
      for (const k of KINDS) {
        const list = by[k];
        if (!list?.length) continue;
        n += list.length;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        saveMany(k, list as any);
      }
      toast(`Ripristinati ${n} elementi`);
    } catch {
      toast("Questo file non sembra un backup del Ricettario");
    }
  };

  const addCustom = (i: IngredientInfo) => {
    updateSettings({ customIngredients: [...settings.customIngredients.filter((c) => c.id !== i.id), i] });
    setCustomOpen(false);
    toast(`«${i.name}» aggiunto agli ingredienti`);
  };

  const syncLabel = {
    off: "Sincronizzazione non attiva", idle: "Tutto sincronizzato", syncing: "Sincronizzo…",
    offline: "Sei offline: sincronizzo appena torna la rete", error: "Errore di sincronizzazione", "signed-out": "Non hai fatto l'accesso",
  }[sync.state];

  return (
    <div className="max-w-2xl space-y-8">
      <h1 className="text-4xl font-bold">Impostazioni</h1>

      <Section title="Account e sincronizzazione">
        <div className="flex items-start gap-3 rounded-2xl bg-ink/[.06] p-4">
          {sync.email ? <Cloud className="mt-0.5 shrink-0" /> : <CloudOff className="mt-0.5 shrink-0" />}
          <div className="min-w-0 flex-1">
            <p className="font-bold">{sync.email ?? "Solo su questo dispositivo"}</p>
            <p className="text-sm text-muted">{sync.email ? syncLabel : SYNC_AVAILABLE ? "Le ricette restano in questo browser. Accedi per sincronizzarle con gli altri dispositivi." : "La sincronizzazione non è configurata."}</p>
            {sync.error && <p className="mt-1 text-sm font-semibold text-tomato">{sync.error}</p>}
            {sync.lastSync && <p className="text-sm text-muted">Ultimo aggiornamento: {new Date(sync.lastSync).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {sync.email && <button className="btn-soft" onClick={sync.syncNow}><RefreshCw size={18} />Sincronizza ora</button>}
          {sync.email
            ? <button className="btn-soft" onClick={() => confirm.ask("Esci da questo dispositivo? Le ricette restano salvate online e tornano quando accedi di nuovo.", "Esci", () => void signOut())}><LogOut size={18} />Esci</button>
            : SYNC_AVAILABLE ? <button className="btn-primary" onClick={onSignedOutLocal}>Accedi o crea l'account</button> : null}
        </div>
      </Section>

      <Section title="Aspetto">
        <Segmented value={theme} onChange={applyTheme} options={[{ value: "auto", label: "Come il telefono" }, { value: "light", label: "Chiaro" }, { value: "dark", label: "Scuro" }]} />
      </Section>

      <Section title="Sempre in casa">
        <p className="text-muted">Questi ingredienti non finiscono mai nella lista di ciò che manca, né nella spesa.</p>
        <div className="flex flex-wrap gap-2">
          {settings.staples.map((s) => (
            <span key={s} className="chip bg-lemon on-block">
              {capitalize(stapleName(s))}
              <button aria-label={`Togli ${stapleName(s)}`} onClick={() => updateSettings({ staples: settings.staples.filter((x) => x !== s) })}><X size={15} /></button>
            </span>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); addStaple(stapleSug[0]?.name ?? stapleText); }} className="flex gap-2">
          <input className="field" value={stapleText} onChange={(e) => setStapleText(e.target.value)} placeholder="Es. olio, farina, zucchero" aria-label="Aggiungi ingrediente sempre in casa" />
          <button className="btn-soft shrink-0" disabled={!stapleText.trim()}><Plus size={18} />Aggiungi</button>
        </form>
        {stapleSug.length > 0 && <div className="flex flex-wrap gap-2">{stapleSug.map((s) => <button key={s.id} className="chip border-2 border-ink" onClick={() => addStaple(s.name)}>{capitalize(s.name)}</button>)}</div>}
        {settings.staples.join() !== DEFAULT_STAPLES.join() && <button className="text-sm font-bold underline underline-offset-4" onClick={() => updateSettings({ staples: DEFAULT_STAPLES })}>Ripristina acqua, sale, pepe</button>}
      </Section>

      <Section title="I miei ingredienti">
        <p className="text-muted">Se un ingrediente non è nel dizionario, aggiungilo con i valori dell'etichetta per avere le calorie corrette nelle ricette.</p>
        {settings.customIngredients.length > 0 && (
          <ul>
            {settings.customIngredients.map((c) => (
              <li key={c.id} className="row">
                <span className="flex-1 font-semibold">{c.name}</span>
                <span className="text-sm text-muted tabular-nums">{Math.round(c.per100.kcal)} kcal/100 g</span>
                <button className="iconbtn" aria-label={`Elimina ${c.name}`} onClick={() => updateSettings({ customIngredients: settings.customIngredients.filter((x) => x.id !== c.id) })}><Trash2 size={18} /></button>
              </li>
            ))}
          </ul>
        )}
        <button className="btn-soft" onClick={() => setCustomOpen(true)}><Plus size={18} />Nuovo ingrediente</button>
        <CustomIngredientSheet open={customOpen} name="" onClose={() => setCustomOpen(false)} onSave={addCustom} />
      </Section>

      <Section title="Foto di frigo e scontrini">
        <p className="text-muted">Per riconoscere gli ingredienti da una foto del frigo serve una chiave gratuita di Google Gemini (aistudio.google.com, voce «Get API key»). Gli scontrini si leggono anche senza chiave, ma meno bene. La chiave resta nel tuo account e viene usata solo per queste foto.</p>
        <div className="flex gap-2">
          <input className="field" type="password" autoComplete="off" value={keyText} onChange={(e) => setKeyText(e.target.value)} placeholder="Chiave API di Gemini" aria-label="Chiave API di Gemini" />
          <button className="btn-soft shrink-0" onClick={saveKey}><KeyRound size={18} />Salva</button>
        </div>
      </Section>

      <Section title="Backup">
        <p className="text-muted">{recipes.length} ricette. Un file con tutto (ricette, dispensa, spesa, foto) da tenere al sicuro o da importare su un altro dispositivo.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-soft" onClick={exportBackup}><Download size={18} />Scarica il backup</button>
          <button className="btn-soft" onClick={() => fileRef.current?.click()}><Upload size={18} />Ripristina da file</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importBackup(f); e.target.value = ""; }} />
        </div>
      </Section>

      {confirm.node}
    </div>
  );
}
