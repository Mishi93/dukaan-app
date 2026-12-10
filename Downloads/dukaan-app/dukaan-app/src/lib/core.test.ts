import { describe, expect, it } from "vitest";
import { parseReceipt } from "./receiptParser";
import { parseIntent } from "./intent";
import { lowStock, weeklySummary } from "./rules";
import { normalizePhone, reminderText, smsLink, waLink } from "./whatsapp";
import { summaryText } from "./speakText";
import { normDigits, parseAmountTokens } from "./text";
import type { Product, Sale, Udhaar } from "./types";

describe("text helpers", () => {
  it("converts Urdu digits", () => {
    expect(normDigits("۱۵۰۰ اور ١٢")).toBe("1500 اور 12");
  });
  it("parses spoken amounts", () => {
    expect(parseAmountTokens(["do", "hazar"])).toBe(2000);
    expect(parseAmountTokens(["1,500"])).toBe(1500);
    expect(parseAmountTokens(["do", "hazar", "paanch", "sau"])).toBe(2500);
    expect(parseAmountTokens(["hello"])).toBeUndefined();
  });
});

describe("receipt parser", () => {
  const text = [
    "AL-NOOR TRADERS",
    "Tel: 021-3600000",
    "Invoice # 4471   Date 05/12/2026",
    "1. Doodh 12 ltr 150",
    "Chawal 10kg x 280 = 2800",
    "Sugar 5 240",
    "چینی ۵ کلو ۷۰۰",
    "Total 3790",
  ].join("\n");
  const lines = parseReceipt(text);
  const by = (n: string) => lines.find((l) => l.name.toLowerCase().includes(n));

  it("skips headers and totals", () => {
    expect(lines.some((l) => /total|tel|invoice/i.test(l.name))).toBe(false);
  });
  it("reads qty, unit, price", () => {
    expect(by("doodh")).toMatchObject({ qty: 12, unit: "litre", price: 150, confidence: "high" });
    expect(by("chawal")).toMatchObject({ qty: 10, unit: "kg", price: 2800, confidence: "high" });
    expect(by("sugar")).toMatchObject({ qty: 5, price: 240 });
  });
  it("handles Urdu script and Urdu digits", () => {
    expect(lines.find((l) => l.name.includes("چینی"))).toMatchObject({ qty: 5, unit: "kg", price: 700 });
  });
  it("tolerates common OCR misreads of units (ltr read as Itr)", () => {
    const [l] = parseReceipt("1. Doodh 12 Itr 150");
    expect(l).toMatchObject({ name: "Doodh", qty: 12, unit: "litre", price: 150, confidence: "high" });
  });
  it("flags odd lines as low confidence", () => {
    const [l] = parseReceipt("Biscuit 5000");
    expect(l.confidence).toBe("low");
  });
});

describe("voice intents", () => {
  it("udhaar add", () => {
    expect(parseIntent("Ahmed ko 1500 udhaar diya")).toEqual({ type: "udhaar_add", customer: "Ahmed", amount: 1500 });
    expect(parseIntent("ahmed 2 hazar udhaar")).toEqual({ type: "udhaar_add", customer: "Ahmed", amount: 2000 });
    expect(parseIntent("احمد ۱۵۰۰ ادھار")).toMatchObject({ type: "udhaar_add", amount: 1500 });
  });
  it("udhaar paid", () => {
    expect(parseIntent("Ahmed ne 1500 wapis kar diye")).toMatchObject({ type: "udhaar_paid", customer: "Ahmed", amount: 1500 });
    expect(parseIntent("Bilal ne paisay de diye")).toMatchObject({ type: "udhaar_paid", customer: "Bilal" });
  });
  it("stock correction", () => {
    expect(parseIntent("doodh 12 litre nahi 10 hai")).toEqual({ type: "stock_set", product: "Doodh", qty: 10 });
  });
  it("sale", () => {
    expect(parseIntent("doodh 2 becha")).toEqual({ type: "sale", product: "Doodh", qty: 2 });
    expect(parseIntent("2 kilo chawal becha")).toEqual({ type: "sale", product: "Chawal", qty: 2 });
  });
  it("queries", () => {
    expect(parseIntent("is hafte kitna becha")).toEqual({ type: "query_week" });
    expect(parseIntent("kaunsa stock kam hai")).toEqual({ type: "query_stock" });
  });
  it("unknown", () => {
    expect(parseIntent("mausam kaisa hai").type).toBe("unknown");
  });
});

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 10, 7, 0, 0);
const prod = (id: string, name: string, qty: number, reorderLevel = 0): Product => ({
  id, name, unit: "pcs", qty, reorderLevel, updated_at: 0, deleted: false,
});
const sale = (productId: string, qty: number, amount: number, daysAgo: number): Sale => ({
  id: crypto.randomUUID(), productId, qty, amount, at: NOW - daysAgo * DAY, updated_at: 0, deleted: false,
});

describe("rules", () => {
  const products = [prod("m", "Doodh", 10), prod("r", "Chawal", 100), prod("s", "Namak", 2, 5)];
  const sales = [sale("m", 70, 7000, 3), sale("r", 14, 3000, 5), sale("m", 5, 500, 20)];

  it("warns by days left and by reorder level", () => {
    const low = lowStock(products, sales, NOW);
    // Doodh: 70 sold in 14d => 5/day => 2 days left. Chawal: 1/day => 100 days. Namak: level.
    expect(low.map((l) => l.product.name)).toEqual(["Doodh", "Namak"]);
    expect(low[0].daysLeft).toBeCloseTo(2);
    expect(low[1].reason).toBe("level");
  });
  it("ignores sales outside the window and deleted products", () => {
    const low = lowStock([{ ...products[0], deleted: true }], sales, NOW);
    expect(low).toEqual([]);
  });

  const udhaar: Udhaar[] = [
    { id: "1", customer: "Ahmed", phone: "", amount: 1500, givenOn: "2026-12-01", dueOn: "2026-12-08", paid: false, updated_at: 0, deleted: false },
    { id: "2", customer: "Ahmed", phone: "", amount: 500, givenOn: "2026-12-02", dueOn: "2026-12-09", paid: false, updated_at: 0, deleted: false },
    { id: "3", customer: "Bilal", phone: "", amount: 900, givenOn: "2026-12-02", dueOn: "2026-12-09", paid: true, updated_at: 0, deleted: false },
  ];
  it("weekly summary totals the last 7 days only", () => {
    const s = weeklySummary(sales, products, udhaar, NOW);
    expect(s.total).toBe(10000);
    expect(s.topItems[0]).toMatchObject({ name: "Doodh", qty: 70 });
    expect(s.topUdhaar).toEqual([{ customer: "Ahmed", amount: 2000 }]);
    expect(s.udhaarOutstanding).toBe(2000);
  });
  it("builds spoken text in both languages", () => {
    const s = weeklySummary(sales, products, udhaar, NOW);
    expect(summaryText(s, "rur")).toContain("10,000 rupay");
    expect(summaryText(s, "ur")).toContain("10,000 روپے");
    expect(summaryText(weeklySummary([], [], [], NOW), "rur")).toContain("koi bikri darj nahi");
  });
});

describe("whatsapp", () => {
  it("normalises Pakistani numbers", () => {
    expect(normalizePhone("0300-1234567")).toBe("923001234567");
    expect(normalizePhone("+92 300 1234567")).toBe("923001234567");
    expect(normalizePhone("3001234567")).toBe("923001234567");
    expect(normalizePhone("12345")).toBeNull();
  });
  it("builds wa.me and sms links", () => {
    const text = reminderText({ customer: "Ahmed", amount: 1500, givenOn: "2026-12-05" }, "Al-Noor", "rur");
    expect(text).toContain("Ahmed");
    expect(text).toContain("1,500");
    expect(waLink("03001234567", text)).toMatch(/^https:\/\/wa\.me\/923001234567\?text=/);
    expect(smsLink("03001234567", text)).toMatch(/^sms:\+923001234567\?body=/);
    expect(waLink("bad", text)).toBeNull();
  });
});
