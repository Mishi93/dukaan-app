import Dexie, { type Table } from "dexie";
import type { Product, Sale, Settings, StockMove, Udhaar } from "./types";

class DukaanDB extends Dexie {
  products!: Table<Product, string>;
  stockMoves!: Table<StockMove, string>;
  sales!: Table<Sale, string>;
  udhaar!: Table<Udhaar, string>;
  settings!: Table<Settings, string>;

  constructor(name = "dukaan-ai") {
    super(name);
    this.version(1).stores({
      products: "id, name, updated_at",
      stockMoves: "id, productId, at, updated_at",
      sales: "id, productId, at, updated_at",
      udhaar: "id, customer, dueOn, paid, updated_at",
      settings: "id",
    });
  }
}

export const db = new DukaanDB();

export const newId = () => crypto.randomUUID();
export const now = () => Date.now();

export const DEFAULT_SETTINGS: Settings = {
  id: "main",
  lang: "rur",
  shopName: "",
  syncUrl: "",
  recoveryCode: "",
  token: "",
  pullCursor: 0,
  lastPushedAt: 0,
};

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get("main")) ?? DEFAULT_SETTINGS;
}

export async function saveSettings(patch: Partial<Settings>) {
  const cur = await getSettings();
  await db.settings.put({ ...cur, ...patch, id: "main" });
}

const norm = (s: string) => s.trim().toLowerCase();

/** Find a live product by name (case-insensitive) or create it. */
export async function findOrCreateProduct(
  name: string,
  unit = "pcs",
  d: DukaanDB = db
): Promise<Product> {
  const all = await d.products.filter((p) => !p.deleted).toArray();
  const hit = all.find((p) => norm(p.name) === norm(name));
  if (hit) return hit;
  const p: Product = {
    id: newId(),
    name: name.trim(),
    unit,
    qty: 0,
    reorderLevel: 0,
    updated_at: now(),
    deleted: false,
  };
  await d.products.put(p);
  return p;
}

/** Change stock by `delta` and record the movement. */
export async function moveStock(
  productId: string,
  delta: number,
  kind: StockMove["kind"],
  price?: number,
  d: DukaanDB = db
) {
  await d.transaction("rw", d.products, d.stockMoves, async () => {
    const p = await d.products.get(productId);
    if (!p) throw new Error("product not found");
    const t = now();
    await d.products.put({ ...p, qty: p.qty + delta, updated_at: t });
    await d.stockMoves.put({
      id: newId(),
      productId,
      delta,
      kind,
      at: t,
      price,
      updated_at: t,
      deleted: false,
    });
  });
}

export async function setStock(productId: string, qty: number) {
  const p = await db.products.get(productId);
  if (!p) throw new Error("product not found");
  await moveStock(productId, qty - p.qty, "adjust");
}

export async function recordSale(productId: string, qty: number, amount = 0) {
  const t = now();
  await db.sales.put({
    id: newId(),
    productId,
    qty,
    amount,
    at: t,
    updated_at: t,
    deleted: false,
  });
  await moveStock(productId, -qty, "sale");
}

export async function addUdhaar(e: Omit<Udhaar, "id" | "updated_at" | "deleted" | "paid">) {
  const row: Udhaar = { ...e, id: newId(), paid: false, updated_at: now(), deleted: false };
  await db.udhaar.put(row);
  return row;
}

export async function markPaid(id: string) {
  const u = await db.udhaar.get(id);
  if (!u) return;
  const t = now();
  await db.udhaar.put({ ...u, paid: true, paidAt: t, updated_at: t });
}

export async function removeRow(table: "products" | "udhaar" | "sales", id: string) {
  const row = await db[table].get(id);
  if (!row) return;
  await db[table].put({ ...row, deleted: true, updated_at: now() } as never);
}
