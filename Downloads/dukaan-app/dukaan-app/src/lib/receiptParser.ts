import type { ReceiptLine } from "./types";
import { normDigits } from "./text";

const UNITS: Record<string, string> = {
  kg: "kg", kgs: "kg", kilo: "kg", کلو: "kg",
  g: "g", gm: "g", gms: "g", gram: "g", گرام: "g",
  l: "litre", itr: "litre", ltr: "litre", ltrs: "litre", litre: "litre", liter: "litre", لیٹر: "litre",
  ml: "ml",
  pc: "pcs", pcs: "pcs", piece: "pcs", pieces: "pcs", عدد: "pcs",
  doz: "dozen", dozen: "dozen", درجن: "dozen",
  pkt: "packet", pkts: "packet", packet: "packet", pack: "packet", پیکٹ: "packet",
  ctn: "carton", carton: "carton", کارٹن: "carton",
  bag: "bag", bags: "bag", بوری: "bag",
  box: "box", ڈبہ: "box",
};

const SKIP_LINE =
  /\b(total|grand|sub\s*total|subtotal|invoice|inv|bill|date|tel|phone|ph|cell|mob|mobile|ntn|strn|gst|tax|cash|change|balance|thank|thanks|receipt|customer|address|discount)\b|کل رقم|ٹوٹل|بل نمبر|فون/i;

const UNIT_ALT = Object.keys(UNITS)
  .filter((u) => /^[a-z]+$/.test(u))
  .sort((a, b) => b.length - a.length)
  .join("|");
// "10kg", "12 ltr", "2.5 kg"
const QTY_UNIT = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${UNIT_ALT})\\b`, "i");

const toNum = (s: string) => Number(s.replace(/,/g, ""));

/** Turn raw OCR text into candidate stock lines. Imperfect by design: low-confidence
 *  lines are flagged so the shopkeeper only needs to check those. */
export function parseReceipt(ocrText: string): ReceiptLine[] {
  const out: ReceiptLine[] = [];

  for (const rawLine of ocrText.split(/\r?\n/)) {
    let line = normDigits(rawLine).replace(/[|_]/g, " ").trim();
    if (line.length < 3) continue;
    if (SKIP_LINE.test(line)) continue;
    line = line.replace(/^\d{1,2}\s*[.)\-:]\s+/, ""); // leading serial number "1. "

    const numbers = [...line.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => ({
      text: m[0],
      index: m.index ?? 0,
      value: toNum(m[0]),
    }));
    if (numbers.length === 0) continue;

    // Item name = leading words before the first number.
    const firstIdx = numbers[0].index;
    const name = line
      .slice(0, firstIdx)
      .replace(/[^A-Za-z؀-ۿ\s'&-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (name.replace(/\s/g, "").length < 2) continue;

    let qty: number | undefined;
    let unit = "pcs";
    let unitFound = false;
    let rest = numbers.map((n) => n.value);

    const qu = line.match(QTY_UNIT);
    if (qu) {
      qty = toNum(qu[1]);
      unit = UNITS[qu[2].toLowerCase()] ?? "pcs";
      unitFound = true;
      const used = toNum(qu[1]);
      const i = rest.indexOf(used);
      if (i >= 0) rest = rest.filter((_, k) => k !== i);
    } else {
      qty = numbers[0].value;
      rest = rest.slice(1);
      // unit word right after the quantity, e.g. "Doodh 12 ltr 150"
      const after = line
        .slice(numbers[0].index + numbers[0].text.length)
        .trim()
        .split(/\s+/)[0]
        ?.toLowerCase();
      if (after && UNITS[after]) {
        unit = UNITS[after];
        unitFound = true;
      }
    }

    // Last remaining number is the line total (or the only price given).
    const price = rest.length ? rest[rest.length - 1] : undefined;

    const sane = qty !== undefined && qty > 0 && qty <= 1000;
    out.push({
      name,
      qty: qty ?? 1,
      unit,
      price,
      confidence: sane && name.length >= 3 && (unitFound || price !== undefined) ? "high" : "low",
      raw: rawLine.trim(),
    });
  }
  return out;
}
