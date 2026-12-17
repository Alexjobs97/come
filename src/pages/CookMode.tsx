import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, ListChecks, Mic, MicOff, Pause, Play, Timer as TimerIcon, Volume2, VolumeX, X } from "lucide-react";
import { useStore } from "../store/store";
import { detectTimers } from "../lib/parser";
import { beep, canListen, canSpeak, keepAwake, listen, speak, stopSpeaking, unlockAudio, type VoiceCommand } from "../lib/cookTools";
import { consumeForRecipe, DEFAULT_STAPLES, matchRecipe } from "../lib/pantry";
import { IngredientList } from "../components/IngredientList";
import { Sheet, Stepper, useToast } from "../components/ui";

interface T { id: number; label: string; total: number; endAt: number | null; left: number; rang: boolean }
const mmss = (s: number) => { const x = Math.max(0, Math.ceil(s)); const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), r = x % 60; return `${h ? h + ":" : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(r).padStart(2, "0")}`; };
const flag = (k: string, d: boolean) => { try { const v = localStorage.getItem(k); return v === null ? d : v === "1"; } catch { return d; } };
const setFlag = (k: string, v: boolean) => { try { localStorage.setItem(k, v ? "1" : "0"); } catch { /* ok */ } };

export default function CookMode() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const { recipes, pantry, settings, index, save, saveMany } = useStore();
  const recipe = recipes.find((r) => r.id === id);
  const [factor, setFactor] = useState(() => parseFloat(sp.get("f") ?? "1") || 1);
  const [limitId, setLimitId] = useState<string | null>(null);
  const [step, setStep] = useState(0); // 0 = ingredienti · 1..n = passaggi · n+1 = fine
  const [timers, setTimers] = useState<T[]>([]);
  const [, tick] = useState(0);
  const [autoRead, setAutoRead] = useState(() => flag("ricettario-autoread", false));
  const [mic, setMic] = useState(false);
  const [ing, setIng] = useState(false);
  const nextId = useRef(1);
  const n = recipe?.steps.length ?? 0;
  const staples = settings.staples ?? DEFAULT_STAPLES;
  const checks = useMemo(() => (recipe && pantry.length ? new Map(matchRecipe(recipe, pantry, staples, factor, index).checks.map((c) => [c.ing.id, c])) : undefined), [recipe, pantry, staples, factor, index]);

  useEffect(() => keepAwake(), []);
  useEffect(() => () => stopSpeaking(), []);

  // orologio: ricalcola ogni 250 ms solo se c'è un timer in corsa
  const running = timers.some((t) => t.endAt !== null);
  useEffect(() => { if (!running) return; const i = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(i); }, [running]);

  // timer scaduti → suono e voce
  useEffect(() => {
    const due = timers.filter((t) => t.endAt !== null && t.endAt <= Date.now() && !t.rang);
    if (!due.length) return;
    setTimers((l) => l.map((t) => (due.some((d) => d.id === t.id) ? { ...t, rang: true } : t)));
    beep(); if (canSpeak()) speak(`Timer finito: ${due[0].label}`);
  });
  const ringing = timers.some((t) => t.rang);
  useEffect(() => { if (!ringing) return; const i = setInterval(() => beep(), 2500); return () => clearInterval(i); }, [ringing]);

  const current = step >= 1 && step <= n ? recipe!.steps[step - 1] : null;
  const detected = useMemo(() => {
    if (!current) return [];
    return current.timerMin ? [{ minutes: current.timerMin, label: `${current.timerMin} min` }] : detectTimers(current.text);
  }, [current]);

  // lettura automatica del passo
  useEffect(() => { if (autoRead && current) speak(current.text); else if (!current) stopSpeaking(); }, [current, autoRead]);

  const startTimer = useCallback((minutes: number, label: string) => {
    unlockAudio();
    setTimers((l) => [...l, { id: nextId.current++, label, total: minutes * 60, endAt: Date.now() + minutes * 60000, left: minutes * 60, rang: false }]);
  }, []);
  const toggleTimer = (t: T) => setTimers((l) => l.map((x) => {
    if (x.id !== t.id) return x;
    return x.endAt === null ? { ...x, endAt: Date.now() + x.left * 1000 } : { ...x, left: Math.max(0, (x.endAt - Date.now()) / 1000), endAt: null };
  }));
  const dropTimer = (id: number) => setTimers((l) => l.filter((x) => x.id !== id));

  const go = useCallback((d: number) => { setStep((s) => Math.max(0, Math.min(n + 1, s + d))); }, [n]);

  // comandi vocali: uso un riferimento per non avere valori vecchi
  const act = useRef<(c: VoiceCommand) => void>(() => {});
  act.current = (c) => {
    if (c === "avanti") go(1);
    else if (c === "indietro") go(-1);
    else if (c === "ripeti") { if (current) speak(current.text); }
    else if (c === "timer") { const d = detected[0]; if (d) startTimer(d.minutes, d.label); }
    else if (c === "stop") { stopSpeaking(); setTimers((l) => l.map((t) => (t.rang ? { ...t, endAt: null, left: 0, rang: false } : t)).filter((t) => t.left > 0 || t.endAt !== null)); }
  };
  useEffect(() => {
    if (!mic) return;
    return listen((c) => act.current(c), (why) => { toast(why); setMic(false); });
  }, [mic, toast]);

  const touch = useRef<number | null>(null);

  if (!recipe) return <div className="p-8"><Link to="/" className="btn-primary">Torna alle ricette</Link></div>;

  const finish = () => {
    const res = consumeForRecipe(recipe, factor, pantry, staples, index);
    if (res.updated.length) saveMany("pantry", res.updated);
    save("recipe", { ...recipe, cookedCount: (recipe.cookedCount ?? 0) + 1, lastCookedAt: Date.now() });
    toast(res.updated.length ? "Dispensa aggiornata" : "Segnata come cucinata");
    nav(`/r/${recipe.id}`, { replace: true });
  };

  const now = Date.now();
  const secsLeft = (t: T) => (t.endAt === null ? t.left : (t.endAt - now) / 1000);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-block-ink text-white" onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (touch.current === null) return; const dx = e.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 70) go(dx < 0 ? 1 : -1); }}>
      {/* barra in alto */}
      <div className="safe-t px-3 pt-2">
        <div className="flex items-center gap-1">
          <button className="iconbtn !text-white hover:!bg-white/10" aria-label="Esci dalla modalità cucina" onClick={() => { stopSpeaking(); nav(`/r/${recipe.id}`, { replace: true }); }}><X size={24} /></button>
          <div className="flex flex-1 gap-1 px-2" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={Math.min(step, n)}>
            {recipe.steps.map((s, i) => <button key={s.id} aria-label={`Vai al passo ${i + 1}`} onClick={() => setStep(i + 1)} className={`h-2 flex-1 rounded-full ${i + 1 <= step ? "bg-lemon" : "bg-white/20"}`} />)}
          </div>
          <button className="iconbtn !text-white hover:!bg-white/10" aria-label="Ingredienti" onClick={() => setIng(true)}><ListChecks size={22} /></button>
          {canSpeak() && (
            <button className="iconbtn !text-white hover:!bg-white/10" aria-pressed={autoRead} aria-label={autoRead ? "Disattiva la lettura automatica" : "Leggi i passaggi ad alta voce"}
              onClick={() => { const v = !autoRead; setAutoRead(v); setFlag("ricettario-autoread", v); unlockAudio(); if (!v) stopSpeaking(); }}>
              {autoRead ? <Volume2 size={22} className="text-lemon" /> : <VolumeX size={22} />}
            </button>
          )}
          {canListen() && (
            <button className="iconbtn !text-white hover:!bg-white/10" aria-pressed={mic} aria-label={mic ? "Disattiva i comandi vocali" : "Attiva i comandi vocali"} onClick={() => { unlockAudio(); setMic((m) => !m); }}>
              {mic ? <Mic size={22} className="text-lemon" /> : <MicOff size={22} />}
            </button>
          )}
        </div>
      </div>

      {/* contenuto */}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-6 md:px-14">
        <div className="mx-auto max-w-3xl">
          {step === 0 && (
            <>
              <h1 className="font-display text-4xl font-extrabold md:text-6xl">{recipe.title}</h1>
              <p className="mt-2 text-lg text-white/70">Metti insieme gli ingredienti, poi inizia.</p>
              <div className="my-5 flex items-center gap-3"><Stepper label="Porzioni" value={Math.max(1, Math.round(recipe.servings * factor))} onChange={(v) => { setFactor(v / recipe.servings); setLimitId(null); }} max={60} /><span className="text-white/70">{recipe.servingsLabel ?? "persone"}</span></div>
              <div className="rounded-blob bg-paper p-4 text-ink"><IngredientList ingredients={recipe.ingredients} factor={factor} limitId={limitId} checks={checks} onLimit={(i, f) => { setFactor(f); setLimitId(i); }} /></div>
            </>
          )}
          {current && (
            <>
              <p className="font-display text-xl font-bold text-lemon">Passo {step} di {n}</p>
              <p className="mt-3 max-w-[30ch] font-display text-[34px] font-bold leading-[1.18] md:max-w-[34ch] md:text-[52px]">{current.text}</p>
              {detected.length > 0 && (
                <div className="mt-6 flex flex-wrap gap-3">
                  {detected.map((d, i) => (
                    <button key={i} className="btn bg-lemon !text-lg text-block-ink" onClick={() => startTimer(d.minutes, d.label)}>
                      <TimerIcon size={22} />Avvia timer {d.label}
                    </button>
                  ))}
                </div>
              )}
              {canSpeak() && <button className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2.5 font-semibold" onClick={() => { unlockAudio(); speak(current.text); }}><Volume2 size={19} />Leggi questo passo</button>}
            </>
          )}
          {step === n + 1 && (
            <div className="pt-10">
              <h1 className="font-display text-6xl font-extrabold md:text-8xl">Buon appetito</h1>
              <p className="mt-3 max-w-md text-lg text-white/70">Se vuoi, tolgo dalla dispensa quello che hai usato e segno la ricetta come cucinata.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button className="btn-primary !text-lg" onClick={finish}><Check size={22} />Ho finito</button>
                <Link to={`/r/${recipe.id}`} replace className="btn bg-white/10">Torna alla ricetta</Link>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* timer attivi */}
      {timers.length > 0 && (
        <div className="noscroll flex gap-2 overflow-x-auto px-4 pb-3" aria-label="Timer">
          {timers.map((t) => {
            const left = secsLeft(t);
            return (
              <div key={t.id} className={`flex shrink-0 items-center gap-3 rounded-2xl py-2 pl-4 pr-2 ${t.rang ? "animate-ring bg-tomato text-block-ink" : "bg-white/12"}`} role="timer" aria-label={t.label}>
                <div>
                  <div className="font-display text-3xl font-extrabold tabular-nums leading-none">{t.rang ? "Finito" : mmss(left)}</div>
                  <div className="mt-0.5 max-w-[11rem] truncate text-xs font-semibold opacity-70">{t.label}</div>
                </div>
                {!t.rang && <button className="iconbtn !text-inherit" aria-label={t.endAt === null ? "Riprendi" : "Pausa"} onClick={() => toggleTimer(t)}>{t.endAt === null ? <Play size={22} /> : <Pause size={22} />}</button>}
                <button className="iconbtn !text-inherit" aria-label={t.rang ? "Ferma l'allarme" : "Elimina il timer"} onClick={() => dropTimer(t.id)}><X size={22} /></button>
              </div>
            );
          })}
        </div>
      )}

      {/* navigazione */}
      <div className="safe-b flex gap-3 px-4 pb-4">
        <button className="btn h-16 w-20 bg-white/12 !text-white" aria-label="Passo precedente" disabled={step === 0} onClick={() => go(-1)}><ArrowLeft size={28} /></button>
        {step <= n && (
          <button className="btn h-16 flex-1 bg-lemon !text-xl text-block-ink" onClick={() => { unlockAudio(); go(1); }}>
            {step === 0 ? "Inizia" : step === n ? "Ho finito" : "Avanti"}<ArrowRight size={26} />
          </button>
        )}
      </div>

      <Sheet open={ing} onClose={() => setIng(false)} title="Ingredienti">
        <IngredientList ingredients={recipe.ingredients} factor={factor} limitId={limitId} checks={checks} onLimit={(i, f) => { setFactor(f); setLimitId(i); }} />
      </Sheet>
    </div>
  );
}
