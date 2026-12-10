import { addUdhaar, db, markPaid, recordSale, setStock } from "./db";
import type { Intent } from "./intent";
import { isoDate, lowStock, weeklySummary } from "./rules";
import { lowStockText, summaryText } from "./speakText";
import type { Lang, Product, Udhaar } from "./types";
import { reminderText, smsLink, waLink } from "./whatsapp";

const norm = (s: string) => s.trim().toLowerCase();
const DAY = 86_400_000;

/** Exact name first, then a prefix/contains match, so "doodh" finds "Doodh (Olpers)". */
export function matchProduct(products: Product[], name: string): Product | undefined {
  const live = products.filter((p) => !p.deleted);
  const n = norm(name);
  return (
    live.find((p) => norm(p.name) === n) ??
    live.find((p) => norm(p.name).startsWith(n) || n.startsWith(norm(p.name))) ??
    live.find((p) => norm(p.name).includes(n) || n.includes(norm(p.name)))
  );
}

export type ActionResult =
  | { ok: true; message: string; speak?: string }
  | { ok: false; reason: "no-pending" | "no-product" | "unknown" };

/** Carry out a confirmed voice/text intent. Writes only happen here, after the user taps confirm. */
export async function executeIntent(intent: Intent, lang: Lang, nowMs = Date.now()): Promise<ActionResult> {
  switch (intent.type) {
    case "udhaar_add": {
      const all = await db.udhaar.filter((u) => !u.deleted).toArray();
      const prev = all.find((u) => norm(u.customer) === norm(intent.customer) && u.phone);
      await addUdhaar({
        customer: intent.customer,
        phone: prev?.phone ?? "",
        amount: intent.amount,
        givenOn: isoDate(nowMs),
        dueOn: isoDate(nowMs + 7 * DAY),
      });
      return { ok: true, message: `${intent.customer}: Rs ${intent.amount.toLocaleString("en-US")}` };
    }
    case "udhaar_paid": {
      const open = (await db.udhaar.filter((u) => !u.deleted && !u.paid).toArray())
        .filter((u) => norm(u.customer) === norm(intent.customer))
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
      if (open.length === 0) return { ok: false, reason: "no-pending" };
      const target: Udhaar = (intent.amount && open.find((u) => u.amount === intent.amount)) || open[0];
      await markPaid(target.id);
      return { ok: true, message: `${target.customer}: Rs ${target.amount.toLocaleString("en-US")}` };
    }
    case "stock_set": {
      const p = matchProduct(await db.products.toArray(), intent.product);
      if (!p) return { ok: false, reason: "no-product" };
      await setStock(p.id, intent.qty);
      return { ok: true, message: `${p.name}: ${intent.qty} ${p.unit}` };
    }
    case "sale": {
      const p = matchProduct(await db.products.toArray(), intent.product);
      if (!p) return { ok: false, reason: "no-product" };
      await recordSale(p.id, intent.qty, 0);
      return { ok: true, message: `${p.name}: ${intent.qty} ${p.unit}` };
    }
    case "query_week": {
      const [sales, products, udhaar] = await Promise.all([
        db.sales.toArray(),
        db.products.toArray(),
        db.udhaar.toArray(),
      ]);
      const t = summaryText(weeklySummary(sales, products, udhaar, nowMs), lang);
      return { ok: true, message: t, speak: t };
    }
    case "query_stock": {
      const [sales, products] = await Promise.all([db.sales.toArray(), db.products.toArray()]);
      const t = lowStockText(lowStock(products, sales, nowMs), lang);
      return { ok: true, message: t, speak: t };
    }
    default:
      return { ok: false, reason: "unknown" };
  }
}

/** Open a prepared reminder in the shopkeeper's own WhatsApp (or SMS). They tap Send. */
export function openReminder(u: Udhaar, shop: string, lang: Lang, channel: "wa" | "sms" = "wa"): boolean {
  const text = reminderText(u, shop, lang);
  const url = channel === "wa" ? waLink(u.phone, text) : smsLink(u.phone, text);
  if (!url) return false;
  window.open(url, "_blank");
  return true;
}
