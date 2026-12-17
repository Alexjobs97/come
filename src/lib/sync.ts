import type { RealtimeChannel } from "@supabase/supabase-js";
import type { EntityKind, EntityMap } from "../types";
import { dirtyRows, getMeta, getRow, markClean, putRows, setMeta, type Row, rowKey } from "./db";
import { supa } from "./supabase";

export type SyncState = "off" | "idle" | "syncing" | "offline" | "error" | "signed-out";

interface RemoteRow {
  kind: EntityKind;
  id: string;
  data: EntityMap[EntityKind];
  deleted: boolean;
  updated_at: number | string;
  server_ts: string;
}

const PAGE = 500;
const PUSH_BATCH = 40;

/**
 * Sincronizzazione "last write wins" per singola entità.
 *  - pull: scarica le righe con server_ts più recente dell'ultimo pull e applica quelle più nuove
 *  - push: invia le righe locali "dirty" tramite la funzione push_entities (che non sovrascrive righe più recenti)
 *  - realtime: un canale Supabase avvisa quando un altro dispositivo scrive
 */
export class SyncEngine {
  private running = false;
  private again = false;
  private channel: RealtimeChannel | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  state: SyncState = "off";
  lastSync: number | null = null;
  error: string | null = null;

  constructor(
    private onRemote: (rows: Row[]) => void,
    private onState: (s: SyncState, info: { lastSync: number | null; error: string | null }) => void,
  ) {}

  private set(s: SyncState, error: string | null = null) {
    this.state = s;
    this.error = error;
    this.onState(s, { lastSync: this.lastSync, error });
  }

  async start() {
    const c = supa();
    if (!c) return this.set("off");
    const { data } = await c.auth.getSession();
    if (!data.session) return this.set("signed-out");
    this.lastSync = (await getMeta<number>("lastSync")) ?? null;
    this.listen();
    await this.run();
  }

  stop() {
    if (this.channel) { void supa()?.removeChannel(this.channel); this.channel = null; }
    if (this.timer) clearTimeout(this.timer);
  }

  /** Chiamala dopo ogni modifica locale: raggruppa le scritture ravvicinate. */
  schedulePush(delay = 800) {
    if (this.state === "off" || this.state === "signed-out") return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), delay);
  }

  private listen() {
    const c = supa();
    if (!c || this.channel) return;
    this.channel = c
      .channel("entities-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "entities" }, (p) => {
        const r = (p.new && Object.keys(p.new).length ? p.new : null) as RemoteRow | null;
        if (r) void this.applyRemote([r]);
      })
      .subscribe();
  }

  private async applyRemote(remote: RemoteRow[]) {
    const incoming: Row[] = [];
    for (const r of remote) {
      const updatedAt = Number(r.updated_at);
      const local = await getRow(r.kind, r.id);
      // se ho una modifica locale non ancora inviata e più recente, la tengo
      if (local && local.updatedAt > updatedAt) continue;
      if (local && local.updatedAt === updatedAt && !local.dirty) continue;
      incoming.push({ key: rowKey(r.kind, r.id), kind: r.kind, id: r.id, data: r.data, updatedAt, deleted: !!r.deleted, dirty: 0 });
    }
    if (incoming.length) {
      await putRows(incoming);
      this.onRemote(incoming);
    }
  }

  async run(): Promise<void> {
    const c = supa();
    if (!c) return this.set("off");
    if (this.running) { this.again = true; return; }
    this.running = true;
    this.set("syncing");
    try {
      const { data: s } = await c.auth.getSession();
      if (!s.session) { this.running = false; return this.set("signed-out"); }
      if (typeof navigator !== "undefined" && navigator.onLine === false) { this.running = false; return this.set("offline"); }

      // 1) invio
      let dirty = await dirtyRows();
      while (dirty.length) {
        const batch = dirty.slice(0, PUSH_BATCH);
        const payload = batch.map((r) => ({ kind: r.kind, id: r.id, data: r.data, deleted: r.deleted, updated_at: r.updatedAt }));
        const { error } = await c.rpc("push_entities", { rows: payload });
        if (error) throw new Error(error.message);
        await markClean(batch.map((r) => ({ key: r.key, updatedAt: r.updatedAt })));
        dirty = dirty.slice(PUSH_BATCH);
      }

      // 2) ricezione
      let cursor = (await getMeta<string>("cursor")) ?? "1970-01-01T00:00:00Z";
      for (;;) {
        const { data, error } = await c
          .from("entities")
          .select("kind,id,data,deleted,updated_at,server_ts")
          .gt("server_ts", cursor)
          .order("server_ts", { ascending: true })
          .limit(PAGE);
        if (error) throw new Error(error.message);
        const rows = (data ?? []) as RemoteRow[];
        if (!rows.length) break;
        await this.applyRemote(rows);
        cursor = rows[rows.length - 1].server_ts;
        await setMeta("cursor", cursor);
        if (rows.length < PAGE) break;
      }

      this.lastSync = Date.now();
      await setMeta("lastSync", this.lastSync);
      this.running = false;
      this.set("idle");
      if (this.again) { this.again = false; void this.run(); }
    } catch (e) {
      this.running = false;
      const msg = e instanceof Error ? e.message : String(e);
      if (/failed to fetch|network|load failed/i.test(msg)) this.set("offline");
      else this.set("error", msg);
    }
  }
}
