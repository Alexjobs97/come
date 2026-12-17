// Strumenti per la modalità cucina: voce, suoni, schermo acceso, comandi vocali. Tutto gratuito e nel browser.

// ───────────── Lettura ad alta voce ─────────────
export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Prepara il testo perché suoni naturale quando letto in italiano. */
export function speechText(t: string): string {
  return t
    .replace(/(\d+)\s*°\s*C?/g, "$1 gradi")
    .replace(/q\.\s?b\.(\s+[A-ZÀ-Ú]|\s*$)/g, "quanto basta.$1") // a fine frase tengo il punto (pausa)
    .replace(/q\.\s?b\./gi, "quanto basta")
    .replace(/\b(\d+)\s*g\b/g, "$1 grammi")
    .replace(/\b(\d+)\s*kg\b/g, "$1 chili")
    .replace(/\b(\d+)\s*ml\b/g, "$1 millilitri")
    .replace(/\b(\d+)\s*l\b/g, "$1 litri")
    .replace(/\b(\d+)\s*min\b/g, "$1 minuti")
    .replace(/(\d+)\s*[-–]\s*(\d+)/g, "$1 o $2")
    .replace(/½/g, "mezzo").replace(/¼/g, "un quarto").replace(/¾/g, "tre quarti");
}

let voiceCache: SpeechSynthesisVoice | null | undefined;
function italianVoice(): SpeechSynthesisVoice | null {
  if (voiceCache) return voiceCache;
  const vs = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("it"));
  // le voci "enhanced/natural/premium" suonano molto meglio
  vs.sort((a, b) => Number(/natural|premium|enhanced|google/i.test(b.name)) - Number(/natural|premium|enhanced|google/i.test(a.name)));
  voiceCache = vs[0] ?? null;
  return voiceCache;
}

export function speak(text: string, onEnd?: () => void): void {
  if (!canSpeak()) return onEnd?.();
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(speechText(text));
  u.lang = "it-IT";
  const v = italianVoice();
  if (v) u.voice = v;
  u.rate = 0.97;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  synth.speak(u);
}
export const stopSpeaking = () => { if (canSpeak()) window.speechSynthesis.cancel(); };

// ───────────── Suono del timer ─────────────
let ctx: AudioContext | null = null;
/** Va chiamata dentro un tocco dell'utente almeno una volta, altrimenti il browser blocca l'audio. */
export function unlockAudio(): void {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
  } catch { /* nessun audio */ }
}

export function beep(times = 3): void {
  try {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = i % 2 ? 880 : 1175;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.22);
      g.gain.exponentialRampToValueAtTime(0.5, t0 + i * 0.22 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.22 + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + i * 0.22); o.stop(t0 + i * 0.22 + 0.2);
    }
  } catch { /* ok */ }
  try { navigator.vibrate?.([200, 100, 200, 100, 200]); } catch { /* ok */ }
}

// ───────────── Schermo sempre acceso ─────────────
type WL = { release: () => Promise<void> };
export function keepAwake(): () => void {
  let lock: WL | null = null;
  let stopped = false;
  const get = async () => {
    try {
      const nav = navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<WL> } };
      if (nav.wakeLock && !stopped && document.visibilityState === "visible") lock = await nav.wakeLock.request("screen");
    } catch { /* non supportato o negato */ }
  };
  void get();
  const vis = () => void get();
  document.addEventListener("visibilitychange", vis);
  return () => { stopped = true; document.removeEventListener("visibilitychange", vis); void lock?.release().catch(() => {}); };
}

// ───────────── Comandi vocali ─────────────
export type VoiceCommand = "avanti" | "indietro" | "ripeti" | "timer" | "stop";

interface Rec { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null }

export const canListen = () => typeof window !== "undefined" && ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

export function matchCommand(t: string): VoiceCommand | null {
  const s = t.toLowerCase();
  if (/\b(avanti|prossimo|successivo|vai|continua|next)\b/.test(s)) return "avanti";
  if (/\b(indietro|precedente|torna|prima)\b/.test(s)) return "indietro";
  if (/\b(ripeti|rileggi|leggi|di nuovo)\b/.test(s)) return "ripeti";
  if (/\b(timer|avvia|parti|via|cronometro)\b/.test(s)) return "timer";
  if (/\b(stop|basta|silenzio|zitto|ferma|spegni)\b/.test(s)) return "stop";
  return null;
}

/** Ascolta comandi in italiano finché non si chiama la funzione restituita. Funziona su Chrome/Edge/Safari recenti. */
export function listen(onCommand: (c: VoiceCommand) => void, onFail: (why: string) => void): () => void {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!R) { onFail("Il tuo browser non supporta i comandi vocali."); return () => {}; }
  const rec = new R();
  rec.lang = "it-IT"; rec.continuous = true; rec.interimResults = false;
  let off = false;
  rec.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const c = matchCommand(e.results[i][0].transcript);
      if (c) onCommand(c);
    }
  };
  rec.onerror = (e) => { if (e.error === "not-allowed" || e.error === "service-not-allowed") { off = true; onFail("Serve il permesso di usare il microfono."); } };
  rec.onend = () => { if (!off) { try { rec.start(); } catch { /* riparte al prossimo giro */ } } };
  try { rec.start(); } catch { onFail("Non riesco ad attivare il microfono."); }
  return () => { off = true; try { rec.stop(); } catch { /* ok */ } };
}
