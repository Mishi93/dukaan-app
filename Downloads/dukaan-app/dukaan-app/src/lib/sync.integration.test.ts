// Runs against a real sync server: SYNC_URL=http://127.0.0.1:8000 npx vitest run sync.integration
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { addUdhaar, db, findOrCreateProduct, getSettings, moveStock, recordSale, saveSettings } from "./db";
import { enableSync, restoreSync, syncNow } from "./sync";

const URL_ = process.env.SYNC_URL;

describe.skipIf(!URL_)("sync against real FastAPI server", () => {
  it("backs up encrypted data and restores it on a 'new phone'", async () => {
    const milk = await findOrCreateProduct("Doodh", "litre");
    await moveStock(milk.id, 20, "purchase", 3000);
    await recordSale(milk.id, 3, 450);
    await addUdhaar({ customer: "Ahmed", phone: "03001234567", amount: 1500, givenOn: "2026-12-05", dueOn: "2026-12-12" });

    const code = await enableSync(URL_!);
    const first = await syncNow();
    expect(first.pushed).toBeGreaterThanOrEqual(5);

    // Server must hold ciphertext only.
    const { token } = await getSettings();
    const exp = await (await fetch(`${URL_}/backup/export`, { headers: { Authorization: `Bearer ${token}` } })).json();
    const sample = exp.tables.products[0].data as string;
    expect(typeof sample).toBe("string");
    expect(sample.startsWith("v1.")).toBe(true);
    expect(JSON.stringify(exp)).not.toContain("Doodh");
    expect(JSON.stringify(exp)).not.toContain("Ahmed");

    // Wipe the phone, restore with the recovery code.
    await Promise.all([db.products.clear(), db.stockMoves.clear(), db.sales.clear(), db.udhaar.clear()]);
    await saveSettings({ token: "", pullCursor: 0 });
    await restoreSync(URL_!, code);
    const back = await syncNow();
    expect(back.pulled).toBeGreaterThanOrEqual(5);

    const p = await db.products.toArray();
    expect(p[0]).toMatchObject({ name: "Doodh", qty: 17 });
    expect((await db.udhaar.toArray())[0]).toMatchObject({ customer: "Ahmed", amount: 1500 });
    expect(await db.sales.count()).toBe(1);

    // Second sync is a no-op.
    const again = await syncNow();
    expect(again.pulled).toBe(0);
  });
});
