import { db, getSettings, saveSettings } from "./db";
import { decryptJson, deriveKey, encryptJson } from "./crypto";

// Local Dexie table -> server table name (must be in the sync server's ALLOWED_TABLES).
const TABLES = {
  products: "products",
  stockMoves: "stock_movements",
  sales: "sales",
  udhaar: "ledger_entries",
} as const;
type LocalTable = keyof typeof TABLES;
const REVERSE = Object.fromEntries(Object.entries(TABLES).map(([k, v]) => [v, k])) as Record<string, LocalTable>;

type Fetch = typeof fetch;

async function api<T>(base: string, path: string, init: RequestInit, f: Fetch, token?: string): Promise<T> {
  const res = await f(base.replace(/\/$/, "") + path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) throw new Error(`${path} failed: ${res.status}`);
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

/** Create a server-side shop. Returns the recovery code the shopkeeper must save. */
export async function enableSync(baseUrl: string, f: Fetch = fetch): Promise<string> {
  const r = await api<{ recovery_code: string; token: string }>(baseUrl, "/auth/register", { method: "POST" }, f);
  await saveSettings({ syncUrl: baseUrl, recoveryCode: r.recovery_code, token: r.token, pullCursor: 0, lastPushedAt: 0 });
  return r.recovery_code;
}

/** New phone: log in with the recovery code, then the next sync pulls everything back. */
export async function restoreSync(baseUrl: string, recoveryCode: string, f: Fetch = fetch) {
  const r = await api<{ token: string }>(baseUrl, "/auth/login", { method: "POST", body: JSON.stringify({ recovery_code: recoveryCode }) }, f);
  await saveSettings({ syncUrl: baseUrl, recoveryCode, token: r.token, pullCursor: 0, lastPushedAt: 0 });
}

export async function syncNow(f: Fetch = fetch): Promise<{ pushed: number; pulled: number }> {
  const s = await getSettings();
  if (!s.syncUrl || !s.token) throw new Error("sync not set up");
  const key = await deriveKey(s.recoveryCode);

  // ---- push local changes ----
  type Out = { table: string; id: string; data: string | null; updated_at: number; deleted: boolean };
  const changes: Out[] = [];
  let maxTs = s.lastPushedAt;
  for (const local of Object.keys(TABLES) as LocalTable[]) {
    const rows = await (db[local] as any).where("updated_at").aboveOrEqual(s.lastPushedAt).toArray();
    for (const row of rows) {
      changes.push({
        table: TABLES[local],
        id: row.id,
        data: row.deleted ? null : await encryptJson(key, row),
        updated_at: row.updated_at,
        deleted: row.deleted,
      });
      maxTs = Math.max(maxTs, row.updated_at);
    }
  }
  for (let i = 0; i < changes.length; i += 500) {
    await api(s.syncUrl, "/sync/push", { method: "POST", body: JSON.stringify({ changes: changes.slice(i, i + 500) }) }, f, s.token);
  }
  await saveSettings({ lastPushedAt: maxTs });

  // ---- pull remote changes ----
  let cursor = s.pullCursor;
  let pulled = 0;
  for (;;) {
    const page = await api<{
      changes: { table: string; id: string; data: string | null; updated_at: number; deleted: boolean }[];
      next_cursor: number;
      has_more: boolean;
    }>(s.syncUrl, `/sync/pull?since=${cursor}&limit=500`, { method: "GET" }, f, s.token);

    for (const ch of page.changes) {
      const local = REVERSE[ch.table];
      if (!local) continue;
      const tbl = db[local] as any;
      const existing = await tbl.get(ch.id);
      if (existing && existing.updated_at >= ch.updated_at) continue; // ours is newer or equal
      if (ch.deleted) {
        if (existing) await tbl.put({ ...existing, deleted: true, updated_at: ch.updated_at });
      } else if (typeof ch.data === "string") {
        const row = await decryptJson<Record<string, unknown>>(key, ch.data);
        await tbl.put({ ...row, id: ch.id, updated_at: ch.updated_at, deleted: false });
      }
      pulled++;
    }
    cursor = page.next_cursor;
    if (!page.has_more) break;
  }
  await saveSettings({ pullCursor: cursor });
  return { pushed: changes.length, pulled };
}
