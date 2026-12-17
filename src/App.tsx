import { lazy, Suspense, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { SYNC_AVAILABLE } from "./config";
import { useStore } from "./store/store";
import { Shell } from "./components/Shell";
import { AuthGate } from "./components/AuthGate";
import Home from "./pages/Home";

// le pagine pesanti si caricano solo quando servono
const RecipeView = lazy(() => import("./pages/RecipeView"));
const RecipeEditor = lazy(() => import("./pages/RecipeEditor"));
const CookMode = lazy(() => import("./pages/CookMode"));
const Pantry = lazy(() => import("./pages/Pantry"));
const Shopping = lazy(() => import("./pages/Shopping"));
const Suggestions = lazy(() => import("./pages/Suggestions"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

const LOCAL_KEY = "ricettario-local-only";

export default function App() {
  const { ready, sync } = useStore();
  const loc = useLocation();
  const [localOnly, setLocalOnly] = useState(() => { try { return localStorage.getItem(LOCAL_KEY) === "1"; } catch { return false; } });

  if (!ready) return <div className="flex h-dvh items-center justify-center font-display text-2xl font-bold text-muted">Ricettario</div>;

  // senza account (e senza aver scelto "solo questo dispositivo") chiediamo l'accesso
  if (SYNC_AVAILABLE && sync.state === "signed-out" && !localOnly) {
    return <AuthGate onLocal={() => { try { localStorage.setItem(LOCAL_KEY, "1"); } catch { /* ok */ } setLocalOnly(true); }} />;
  }

  // la modalità cucina occupa tutto lo schermo
  const cooking = loc.pathname.startsWith("/cucina/");
  const routes = (
    <Suspense fallback={<div className="p-8 text-muted">Carico…</div>}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/r/:id" element={<RecipeView />} />
        <Route path="/nuova" element={<RecipeEditor />} />
        <Route path="/modifica/:id" element={<RecipeEditor />} />
        <Route path="/cucina/:id" element={<CookMode />} />
        <Route path="/dispensa" element={<Pantry />} />
        <Route path="/spesa" element={<Shopping />} />
        <Route path="/consigli" element={<Suggestions />} />
        <Route path="/impostazioni" element={<SettingsPage onSignedOutLocal={() => { try { localStorage.removeItem(LOCAL_KEY); } catch { /* ok */ } setLocalOnly(false); }} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
  return cooking ? routes : <Shell>{routes}</Shell>;
}
