import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { addUdhaar, db, findOrCreateProduct, moveStock, recordSale } from "./db";
import { executeIntent, matchProduct } from "./actions";
import { parseIntent } from "./intent";

const NOW = new Date(2026, 11, 10, 12, 0, 0).getTime();

beforeEach(async () => {
  await Promise.all([db.products.clear(), db.stockMoves.clear(), db.sales.clear(), db.udhaar.clear()]);
});

describe("executeIntent (voice -> database)", () => {
  it("records udhaar with a +7 day due date and reuses a known phone", async () => {
    await addUdhaar({ customer: "Ahmed", phone: "03001234567", amount: 100, givenOn: "2026-11-01", dueOn: "2026-11-08" });
    const r = await executeIntent(parseIntent("Ahmed ko 1500 udhaar diya"), "rur", NOW);
    expect(r.ok).toBe(true);
    const rows = (await db.udhaar.toArray()).filter((u) => u.amount === 1500);
    expect(rows[0]).toMatchObject({ customer: "Ahmed", phone: "03001234567", givenOn: "2026-12-10", dueOn: "2026-12-17", paid: false });
  });

  it("marks the matching udhaar paid, or says none is pending", async () => {
    await addUdhaar({ customer: "Bilal", phone: "", amount: 900, givenOn: "2026-12-01", dueOn: "2026-12-08" });
    expect((await executeIntent(parseIntent("Bilal ne 900 wapis kiye"), "rur", NOW)).ok).toBe(true);
    expect((await db.udhaar.toArray())[0].paid).toBe(true);
    expect(await executeIntent(parseIntent("Bilal ne 900 wapis kiye"), "rur", NOW)).toEqual({ ok: false, reason: "no-pending" });
  });

  it("corrects stock by voice and records sales", async () => {
    const milk = await findOrCreateProduct("Doodh", "litre");
    await moveStock(milk.id, 12, "purchase");
    await executeIntent(parseIntent("doodh 12 litre nahi 10 hai"), "rur", NOW);
    expect((await db.products.get(milk.id))!.qty).toBe(10);
    await executeIntent(parseIntent("doodh 2 becha"), "rur", NOW);
    expect((await db.products.get(milk.id))!.qty).toBe(8);
    expect(await db.sales.count()).toBe(1);
  });

  it("refuses unknown products instead of inventing them", async () => {
    expect(await executeIntent(parseIntent("pyaz 2 becha"), "rur", NOW)).toEqual({ ok: false, reason: "no-product" });
    expect(await db.products.count()).toBe(0);
  });

  it("answers the weekly question with a speakable text", async () => {
    const milk = await findOrCreateProduct("Doodh", "litre");
    await moveStock(milk.id, 50, "purchase");
    await recordSale(milk.id, 4, 600);
    const r = await executeIntent(parseIntent("is hafte kitna becha"), "rur", Date.now());
    expect(r.ok && r.speak).toContain("600");
  });
});

describe("matchProduct", () => {
  const p = (name: string) => ({ id: name, name, unit: "pcs", qty: 0, reorderLevel: 0, updated_at: 0, deleted: false });
  it("matches exact, prefix and contains", () => {
    const list = [p("Doodh Olpers"), p("Chawal")];
    expect(matchProduct(list, "doodh")?.name).toBe("Doodh Olpers");
    expect(matchProduct(list, "chawal")?.name).toBe("Chawal");
    expect(matchProduct(list, "olpers")?.name).toBe("Doodh Olpers");
    expect(matchProduct(list, "pyaz")).toBeUndefined();
  });
});
