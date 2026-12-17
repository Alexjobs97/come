import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

// ───────────── Notifiche ─────────────
interface Toast { id: number; text: string; action?: { label: string; run: () => void } }
const ToastCtx = createContext<(text: string, action?: Toast["action"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const n = useRef(0);
  const push = useCallback((text: string, action?: Toast["action"]) => {
    const id = ++n.current;
    setList((l) => [...l.slice(-2), { id, text, action }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), action ? 6000 : 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className="pointer-events-auto flex max-w-md animate-pop items-center gap-3 rounded-full bg-ink py-2.5 pl-5 pr-3 text-paper">
            <span className="text-[15px] font-medium">{t.text}</span>
            {t.action && (
              <button className="rounded-full bg-paper/15 px-3 py-1 text-sm font-bold" onClick={() => { t.action!.run(); setList((l) => l.filter((x) => x.id !== t.id)); }}>
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ───────────── Finestra (foglio dal basso su telefono) ─────────────
export function Sheet({ open, onClose, title, children, tall }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; tall?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  // nel body: così i pulsanti del foglio non vengono mai considerati parte di un modulo della pagina
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-ink/50" onClick={onClose} />
      <div className={`relative flex w-full animate-sheetUp flex-col rounded-t-blob bg-paper md:max-w-xl md:rounded-blob ${tall ? "h-[92dvh] md:h-[85dvh]" : "max-h-[88dvh]"}`}>
        <div className="flex items-center justify-between px-5 pb-1 pt-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <button type="button" className="iconbtn -mr-2" onClick={onClose} aria-label="Chiudi"><X size={22} /></button>
        </div>
        <div className="safe-b min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

// ───────────── Pezzi riutilizzabili ─────────────
export function Empty({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-start gap-3 py-14">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-lemon on-block">{icon}</div>
      <h2 className="text-2xl font-bold leading-tight">{title}</h2>
      <p className="text-muted">{text}</p>
      {children && <div className="mt-1 flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: string }> }) {
  return (
    <div className="inline-flex rounded-full bg-ink/[.07] p-1" role="tablist">
      {options.map((o) => (
        <button type="button" key={o.value} role="tab" aria-selected={value === o.value}
          className={`rounded-full px-4 py-2 text-sm font-bold transition-colors ${value === o.value ? "bg-ink text-paper" : "text-ink/70"}`}
          onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Label({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <span className="text-sm font-bold">{children}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

export function Stepper({ value, onChange, min = 1, max = 99, step = 1, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; label: string }) {
  return (
    <div className="inline-flex items-center rounded-full bg-ink/[.07]" role="group" aria-label={label}>
      <button className="iconbtn" aria-label="Diminuisci" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
      <span className="min-w-[2.5ch] text-center text-lg font-bold tabular-nums">{value}</span>
      <button className="iconbtn" aria-label="Aumenta" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
    </div>
  );
}

/** Conferma in due tempi senza finestre del browser. */
export function useConfirm() {
  const [pending, setPending] = useState<{ text: string; ok: string; run: () => void } | null>(null);
  const ask = (text: string, ok: string, run: () => void) => setPending({ text, ok, run });
  const node = (
    <Sheet open={!!pending} onClose={() => setPending(null)} title="Sei sicuro?">
      <p className="mb-5 text-muted">{pending?.text}</p>
      <div className="flex gap-2">
        <button className="btn-soft flex-1" onClick={() => setPending(null)}>Annulla</button>
        <button className="btn-primary flex-1" onClick={() => { pending?.run(); setPending(null); }}>{pending?.ok}</button>
      </div>
    </Sheet>
  );
  return { ask, node };
}

export const fmtDate = (ms?: number) => (ms ? new Date(ms).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) : "");
export const fmtTime = (m?: number) => {
  if (!m) return "";
  const h = Math.floor(m / 60), r = Math.round(m % 60);
  return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`;
};
