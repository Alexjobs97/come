import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { EntityKind, EntityMap, PantryItem, Recipe, Settings, ShoppingItem, StoredImage } from "../types";
import { loadAll, putRows, rowKey, type Row } from "../lib/db";
import { IngredientIndex } from "../lib/ingredients";
import { DEFAULT_STAPLES } from "../lib/pantry";
import { SyncEngine, type SyncState } from "../lib/sync";
import { supa } from "../lib/supabase";

type Tables = { [K in EntityKind]: Map<string, EntityMap[K]> };

const defaultSettings = (): Settings => ({ id: "settings", staples: DEFAULT_STAPLES, customIngredients: [], updatedAt: 0 });
const emptyTables = (): Tables => ({ recipe: new Map(), pantry: new Map(), shopping: new Map(), image: new Map(), settings: new Map() });

export interface SyncInfo { state: SyncState; lastSync: number | null; error: string | null; email: string | null; }

interface Store {
  ready: boolean;
  recipes: Recipe[];
  pantry: PantryItem[];
  shopping: ShoppingItem[];
  settings: Settings;
  index: IngredientIndex;
  getImage: (id?: string) => string | undefined;
  save: <K extends EntityKind>(kind: K, entity: EntityMap[K]) => EntityMap[K];
  saveMany: <K extends EntityKind>(kind: K, entities: EntityMap[K][]) => void;
  remove: (kind: EntityKind, id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  sync: SyncInfo & { syncNow: () => void };
}

const Ctx = createContext<Store | null>(null);
export const useStore = (): Store => {
  const s = useContext(Ctx);
  if (!s) throw new Error("StoreProvider mancante");
  return s;
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [tables, setTables] = useState<Tables>(emptyTables);
  const [ready, setReady] = useState(false);
  const [syncInfo, setSyncInfo] = useState<SyncInfo>({ state: "off", lastSync: null, error: null, email: null });
  const engine = useRef<SyncEngine | null>(null);

  const applyRows = useCallback((rows: Row[]) => {
    setTables((prev) => {
      const next: Tables = { recipe: new Map(prev.recipe), pantry: new Map(prev.pantry), shopping: new Map(prev.shopping), image: new Map(prev.image), settings: new Map(prev.settings) };
      for (const r of rows) (next[r.kind] as Map<string, unknown>).set(r.id, { ...(r.data as object), deleted: r.deleted });
      return next;
    });
  }, []);

  // caricamento iniziale dal database locale
  useEffect(() => {
    let alive = true;
    loadAll().then((rows) => { if (alive) { applyRows(rows); setReady(true); } }).catch(() => setReady(true));
    return () => { alive = false; };
  }, [applyRows]);

  // sincronizzazione
  useEffect(() => {
    const c = supa();
    const eng = new SyncEngine(
      (rows) => applyRows(rows),
      (state, info) => setSyncInfo((p) => ({ ...p, state, lastSync: info.lastSync, error: info.error })),
    );
    engine.current = eng;
    if (!c) { setSyncInfo((p) => ({ ...p, state: "off" })); return; }
    void c.auth.getSession().then(({ data }) => setSyncInfo((p) => ({ ...p, email: data.session?.user.email ?? null })));
    const { data: sub } = c.auth.onAuthStateChange((_ev, session) => {
      setSyncInfo((p) => ({ ...p, email: session?.user.email ?? null }));
      if (session) void eng.start(); else { eng.stop(); setSyncInfo((p) => ({ ...p, state: "signed-out" })); }
    });
    void eng.start();
    const refresh = () => { if (document.visibilityState === "visible") void eng.run(); };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => { sub.subscription.unsubscribe(); eng.stop(); document.removeEventListener("visibilitychange", refresh); window.removeEventListener("online", refresh); };
  }, [applyRows]);

  const persist = useCallback(<K extends EntityKind>(kind: K, entities: EntityMap[K][]) => {
    const now = Date.now();
    const rows: Row[] = entities.map((e) => {
      const deleted = !!(e as { deleted?: boolean }).deleted;
      return { key: rowKey(kind, e.id), kind, id: e.id, data: e, updatedAt: (e as { updatedAt: number }).updatedAt ?? now, deleted, dirty: 1 };
    });
    void putRows(rows).then(() => engine.current?.schedulePush());
    applyRows(rows);
  }, [applyRows]);

  const save = useCallback(<K extends EntityKind>(kind: K, entity: EntityMap[K]): EntityMap[K] => {
    const e = { ...entity, updatedAt: Date.now() } as EntityMap[K];
    persist(kind, [e]);
    return e;
  }, [persist]);

  const saveMany = useCallback(<K extends EntityKind>(kind: K, entities: EntityMap[K][]) => {
    const now = Date.now();
    persist(kind, entities.map((e) => ({ ...e, updatedAt: now } as EntityMap[K])));
  }, [persist]);

  const remove = useCallback((kind: EntityKind, id: string) => {
    const cur = tables[kind].get(id);
    if (!cur) return;
    persist(kind, [{ ...cur, deleted: true, updatedAt: Date.now() } as EntityMap[typeof kind]]);
  }, [tables, persist]);

  const settings = useMemo(() => tables.settings.get("settings") ?? defaultSettings(), [tables.settings]);
  const updateSettings = useCallback((patch: Partial<Settings>) => { save("settings", { ...settings, ...patch }); }, [save, settings]);

  const live = <T extends { deleted?: boolean }>(m: Map<string, T>): T[] => [...m.values()].filter((x) => !x.deleted);
  const recipes = useMemo(() => live(tables.recipe).sort((a, b) => b.updatedAt - a.updatedAt), [tables.recipe]);
  const pantry = useMemo(() => live(tables.pantry), [tables.pantry]);
  const shopping = useMemo(() => live(tables.shopping), [tables.shopping]);
  const index = useMemo(() => new IngredientIndex(settings.customIngredients), [settings.customIngredients]);
  const getImage = useCallback((id?: string) => (id ? (tables.image.get(id) as StoredImage | undefined)?.data : undefined), [tables.image]);

  const value: Store = {
    ready, recipes, pantry, shopping, settings, index, getImage, save, saveMany, remove, updateSettings,
    sync: { ...syncInfo, syncNow: () => void engine.current?.run() },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
