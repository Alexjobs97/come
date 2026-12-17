import { useState } from "react";
import { signIn, signUp, resetPassword } from "../lib/supabase";

type Mode = "in" | "up" | "reset";

export function AuthGate({ onLocal }: { onLocal: () => void }) {
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    if (mode === "in") {
      const err = await signIn(email, password);
      if (err) setMsg({ ok: false, text: err });
    } else if (mode === "up") {
      const r = await signUp(email, password);
      if (r.error) setMsg({ ok: false, text: r.error });
      else if (r.needsConfirm) setMsg({ ok: true, text: "Ti ho mandato un'email: apri il link per confermare, poi accedi." });
    } else {
      const err = await resetPassword(email);
      setMsg(err ? { ok: false, text: err } : { ok: true, text: "Se l'email è registrata, riceverai un link per scegliere una nuova password." });
    }
    setBusy(false);
  }

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <div className="flex flex-1 flex-col justify-end bg-lemon p-8 on-block md:p-14">
        <h1 className="font-display text-[64px] font-extrabold leading-[.92] md:text-[96px]">Ricettario</h1>
        <p className="mt-4 max-w-sm text-lg font-medium">Le vostre ricette, la dispensa e la spesa. Sempre uguali su ogni telefono.</p>
      </div>
      <form onSubmit={submit} className="flex flex-1 flex-col justify-center gap-4 p-8 md:max-w-xl md:p-14">
        <h2 className="text-3xl font-bold">{mode === "in" ? "Accedi" : mode === "up" ? "Crea l'account" : "Recupera la password"}</h2>
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">Email</span>
          <input className="field" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== "reset" && (
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">Password</span>
            <input className="field" type="password" minLength={6} required autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {msg && <p role="alert" className={`rounded-2xl px-4 py-3 text-sm font-semibold ${msg.ok ? "bg-basil/30" : "bg-tomato/20"}`}>{msg.text}</p>}
        <button className="btn-primary" disabled={busy}>{busy ? "Un attimo…" : mode === "in" ? "Accedi" : mode === "up" ? "Crea account" : "Invia il link"}</button>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold">
          {mode !== "in" && <button type="button" className="underline underline-offset-4" onClick={() => { setMode("in"); setMsg(null); }}>Ho già un account</button>}
          {mode !== "up" && <button type="button" className="underline underline-offset-4" onClick={() => { setMode("up"); setMsg(null); }}>Prima volta qui</button>}
          {mode === "in" && <button type="button" className="underline underline-offset-4" onClick={() => { setMode("reset"); setMsg(null); }}>Password dimenticata</button>}
        </div>
        <hr className="my-2 border-line" />
        <button type="button" className="btn-soft" onClick={onLocal}>Usa solo su questo dispositivo</button>
        <p className="text-sm text-muted">Senza account le ricette restano in questo browser e non si sincronizzano. Potrai accedere più tardi dalle impostazioni.</p>
      </form>
    </div>
  );
}
