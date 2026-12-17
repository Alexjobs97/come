import type { ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { BookOpen, Refrigerator, Settings, ShoppingBasket, Sparkles, Plus, Cloud, CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import { useStore } from "../store/store";

const NAV = [
  { to: "/", label: "Ricette", icon: BookOpen, end: true },
  { to: "/consigli", label: "Cosa cucino", icon: Sparkles },
  { to: "/dispensa", label: "Dispensa", icon: Refrigerator },
  { to: "/spesa", label: "Spesa", icon: ShoppingBasket },
];

function SyncDot() {
  const { sync } = useStore();
  const nav = useNavigate();
  const map = {
    off: { icon: CloudOff, text: "Solo su questo dispositivo", cls: "text-muted" },
    "signed-out": { icon: CloudOff, text: "Non sincronizzato", cls: "text-muted" },
    idle: { icon: Cloud, text: "Sincronizzato", cls: "text-ink" },
    syncing: { icon: RefreshCw, text: "Sincronizzo…", cls: "text-ink animate-spin" },
    offline: { icon: CloudOff, text: "Offline: sincronizzo appena torna la rete", cls: "text-muted" },
    error: { icon: TriangleAlert, text: sync.error ?? "Errore di sincronizzazione", cls: "text-tomato" },
  } as const;
  const m = map[sync.state];
  const Icon = m.icon;
  return (
    <button className="iconbtn" aria-label={m.text} title={m.text} onClick={() => (sync.state === "idle" || sync.state === "error" || sync.state === "offline" ? sync.syncNow() : nav("/impostazioni"))}>
      <Icon size={21} className={m.cls} />
    </button>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const onHome = pathname === "/";
  return (
    <div className="min-h-dvh md:pl-64">
      {/* binario laterale (desktop) */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r-2 border-line px-5 py-7 md:flex">
        <button onClick={() => nav("/")} className="mb-9 flex items-center gap-3 text-left">
          <img src="./icon.svg" alt="" className="h-10 w-10 rounded-xl" />
          <span className="font-display text-[26px] font-extrabold leading-none">Ricettario</span>
        </button>
        <nav className="flex flex-col gap-1.5" aria-label="Principale">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => `flex items-center gap-3 rounded-2xl px-4 py-3 text-[17px] font-bold transition-colors ${isActive ? "bg-ink text-paper" : "hover:bg-ink/[.07]"}`}>
              <n.icon size={22} />{n.label}
            </NavLink>
          ))}
        </nav>
        <button className="btn-primary mt-6 w-full" onClick={() => nav("/nuova")}><Plus size={20} />Nuova ricetta</button>
        <div className="mt-auto flex items-center gap-1">
          <NavLink to="/impostazioni" className={({ isActive }) => `flex flex-1 items-center gap-3 rounded-2xl px-4 py-3 font-bold ${isActive ? "bg-ink text-paper" : "hover:bg-ink/[.07]"}`}>
            <Settings size={21} />Impostazioni
          </NavLink>
          <SyncDot />
        </div>
      </aside>

      {/* testata (telefono) */}
      <header className="safe-t sticky top-0 z-30 flex items-center justify-between bg-paper/90 px-4 py-2 backdrop-blur md:hidden">
        <button onClick={() => nav("/")} className="font-display text-[26px] font-extrabold">Ricettario</button>
        <div className="flex items-center">
          <SyncDot />
          <NavLink to="/impostazioni" className="iconbtn" aria-label="Impostazioni"><Settings size={21} /></NavLink>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-2 md:px-10 md:pb-16 md:pt-8">{children}</main>

      {/* barra in basso (telefono) */}
      <nav className="safe-b fixed inset-x-0 bottom-0 z-40 border-t-2 border-line bg-paper/95 backdrop-blur md:hidden" aria-label="Principale">
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2.5 text-[12px] font-bold ${isActive ? "text-ink" : "text-muted"}`}>
              {({ isActive }) => (
                <>
                  <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${isActive ? "bg-lemon on-block" : ""}`}><n.icon size={22} /></span>
                  {n.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
      {onHome && (
        <button onClick={() => nav("/nuova")} aria-label="Nuova ricetta"
          className="safe-b fixed bottom-[88px] right-4 z-40 flex h-14 items-center gap-2 rounded-full bg-tomato px-5 font-bold text-block-ink active:scale-95 md:hidden">
          <Plus size={22} />Nuova
        </button>
      )}
    </div>
  );
}
