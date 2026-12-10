import type { Product, Sale, Udhaar } from "./types";

const DAY = 24 * 60 * 60 * 1000;

export interface LowStockItem {
  product: Product;
  avgDaily: number;
  daysLeft: number | null; // null = no recent sales to estimate from
  reason: "level" | "days";
}

/**
 * Plain-rules stock warning. A product is flagged when it is at/below its reorder level,
 * or when (qty / average daily sales over the last `windowDays`) is `warnDays` or fewer.
 */
export function lowStock(
  products: Product[],
  sales: Sale[],
  nowMs: number,
  windowDays = 14,
  warnDays = 3
): LowStockItem[] {
  const since = nowMs - windowDays * DAY;
  const soldBy = new Map<string, number>();
  for (const s of sales) {
    if (s.deleted || s.at < since) continue;
    soldBy.set(s.productId, (soldBy.get(s.productId) ?? 0) + s.qty);
  }

  const items: LowStockItem[] = [];
  for (const p of products) {
    if (p.deleted) continue;
    const avgDaily = (soldBy.get(p.id) ?? 0) / windowDays;
    const daysLeft = avgDaily > 0 ? p.qty / avgDaily : null;
    const byLevel = p.reorderLevel > 0 && p.qty <= p.reorderLevel;
    const byDays = daysLeft !== null && daysLeft <= warnDays;
    if (byLevel || byDays) {
      items.push({ product: p, avgDaily, daysLeft, reason: byLevel ? "level" : "days" });
    }
  }
  return items.sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity));
}

export interface WeeklySummary {
  total: number; // PKR from sales with an amount entered
  salesCount: number;
  topItems: { name: string; qty: number; unit: string }[];
  topUdhaar: { customer: string; amount: number }[];
  udhaarOutstanding: number;
}

export function weeklySummary(
  sales: Sale[],
  products: Product[],
  udhaar: Udhaar[],
  nowMs: number
): WeeklySummary {
  const since = nowMs - 7 * DAY;
  const byId = new Map(products.map((p) => [p.id, p]));
  const qtyBy = new Map<string, number>();
  let total = 0;
  let salesCount = 0;

  for (const s of sales) {
    if (s.deleted || s.at < since || s.at > nowMs) continue;
    total += s.amount;
    salesCount += 1;
    qtyBy.set(s.productId, (qtyBy.get(s.productId) ?? 0) + s.qty);
  }

  const topItems = [...qtyBy.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .flatMap(([id, qty]) => {
      const p = byId.get(id);
      return p ? [{ name: p.name, qty, unit: p.unit }] : [];
    });

  const owed = new Map<string, number>();
  let udhaarOutstanding = 0;
  for (const u of udhaar) {
    if (u.deleted || u.paid) continue;
    owed.set(u.customer, (owed.get(u.customer) ?? 0) + u.amount);
    udhaarOutstanding += u.amount;
  }
  const topUdhaar = [...owed.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([customer, amount]) => ({ customer, amount }));

  return { total, salesCount, topItems, topUdhaar, udhaarOutstanding };
}

/** Local-date YYYY-MM-DD. */
export function isoDate(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const isDue = (u: Udhaar, todayIso: string) => !u.deleted && !u.paid && u.dueOn <= todayIso;
