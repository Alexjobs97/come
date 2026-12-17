import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { EntityKind, EntityMap } from "../types";

/** Riga locale: l'entità più un flag "da inviare" (dirty) per la sincronizzazione. */
export interface Row<K extends EntityKind = EntityKind> {
  key: string;                // `${kind}:${id}`
  kind: K;
  id: string;
  data: EntityMap[K];
  updatedAt: number;
  deleted: boolean;
  dirty: 0 | 1;
}

interface Schema extends DBSchema {
  rows: { key: string; value: Row; indexes: { kind: string; dirty: number } };
  meta: { key: string; value: unknown };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;
const db = () =>
  (dbp ??= openDB<Schema>("ricettario", 1, {
    upgrade(d) {
      const rows = d.createObjectStore("rows", { keyPath: "key" });
      rows.createIndex("kind", "kind");
      rows.createIndex("dirty", "dirty");
      d.createObjectStore("meta");
    },
  }));

export const rowKey = (kind: EntityKind, id: string) => `${kind}:${id}`;

export async function loadAll(): Promise<Row[]> {
  return (await db()).getAll("rows");
}

export async function getRow(kind: EntityKind, id: string): Promise<Row | undefined> {
  return (await db()).get("rows", rowKey(kind, id));
}

export async function putRows(rows: Row[]): Promise<void> {
  if (!rows.length) return;
  const d = await db();
  const tx = d.transaction("rows", "readwrite");
  await Promise.all([...rows.map((r) => tx.store.put(r)), tx.done]);
}

export async function dirtyRows(): Promise<Row[]> {
  return (await db()).getAllFromIndex("rows", "dirty", 1);
}

/** Dopo un push riuscito azzera il flag dirty solo se la riga non è cambiata nel frattempo. */
export async function markClean(sent: Array<{ key: string; updatedAt: number }>): Promise<void> {
  const d = await db();
  const tx = d.transaction("rows", "readwrite");
  for (const s of sent) {
    const cur = await tx.store.get(s.key);
    if (cur && cur.updatedAt === s.updatedAt && cur.dirty) await tx.store.put({ ...cur, dirty: 0 });
  }
  await tx.done;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get("meta", key)) as T | undefined;
}
export async function setMeta(key: string, value: unknown): Promise<void> {
  await (await db()).put("meta", value, key);
}

export async function clearAll(): Promise<void> {
  const d = await db();
  await Promise.all([d.clear("rows"), d.clear("meta")]);
}
