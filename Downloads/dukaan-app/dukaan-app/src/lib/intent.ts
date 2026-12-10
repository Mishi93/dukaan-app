import { normDigits, parseAmountTokens, parseNum, stripPunct } from "./text";

export type Intent =
  | { type: "udhaar_add"; customer: string; amount: number }
  | { type: "udhaar_paid"; customer: string; amount?: number }
  | { type: "stock_set"; product: string; qty: number }
  | { type: "sale"; product: string; qty: number }
  | { type: "query_week" }
  | { type: "query_stock" }
  | { type: "unknown"; text: string };

const has = (toks: string[], words: string[]) => toks.some((t) => words.includes(t));

const UDHAAR = ["udhaar", "udhar", "uddhar", "ادھار", "ادھارا"];
const SOLD = ["becha", "beche", "bechi", "bech", "sold", "بیچا", "بیچے", "بیچی"];
const PAID_STRONG = ["wapis", "wapas", "paid", "ada", "jama", "واپس", "ادا", "جمع"];
const PAID_WEAK = ["diye", "diya", "دیے", "دیا"];
const WEEK = ["hafte", "haftay", "hafta", "week", "weekly", "ہفتے", "ہفتہ", "ہفتے"];
const IS = ["hai", "hain", "he", "ہے", "ہیں"];
const STOCK_WORDS = ["stock", "اسٹاک", "maal", "مال"];
const LOW_WORDS = ["kam", "khatam", "low", "konsa", "kaunsa", "کم", "ختم"];

const NOISE = new Set([
  "ko", "ne", "ka", "ki", "ke", "se", "ho", "gaya", "gayi", "gaye", "rupay", "rupaye", "rupees",
  "rs", "paisay", "paise", "pese", "ab", "abhi", "bhi", "aur", "nahi", "nahin", "stock", "mein",
  "main", "ہو", "کو", "نے", "کا", "کی", "کے", "سے", "روپے", "اب", "نہیں", "اور", "میں",
  "kitna", "kitne", "is", "iss", "aaj", "aj", "sirf", "total",
]);
const UNIT_WORDS = new Set([
  "kg", "kilo", "litre", "liter", "ltr", "packet", "pkt", "dozen", "pcs", "gram", "bori",
  "کلو", "لیٹر", "پیکٹ", "درجن", "عدد", "بوری",
]);

const cap = (s: string) => (/^[a-z]/.test(s) ? s[0].toUpperCase() + s.slice(1) : s);

/** First run of words before any number / particle: usually the person's or item's name. */
function leadingName(toks: string[]): string {
  const out: string[] = [];
  for (const t of toks) {
    if (parseNum(t) !== undefined || NOISE.has(t) || UNIT_WORDS.has(t)) {
      if (out.length) break;
      continue;
    }
    if (UDHAAR.includes(t) || SOLD.includes(t) || PAID_STRONG.includes(t) || PAID_WEAK.includes(t)) {
      if (out.length) break;
      continue;
    }
    out.push(t);
  }
  return cap(out.join(" "));
}

/** Words that are neither numbers, units nor particles, e.g. the product in "2 kilo chawal becha". */
function contentWords(toks: string[]): string {
  return toks
    .filter(
      (t) =>
        parseNum(t) === undefined &&
        !NOISE.has(t) &&
        !UNIT_WORDS.has(t) &&
        !SOLD.includes(t) &&
        !IS.includes(t)
    )
    .join(" ");
}

/**
 * Rule-based understanding of short shopkeeper commands in Roman Urdu or Urdu script.
 * No LLM: transparent keyword rules, so a wrong hearing is easy to see and correct.
 */
export function parseIntent(input: string): Intent {
  const text = stripPunct(normDigits(input.toLowerCase()));
  const toks = text.split(" ").filter(Boolean);
  if (toks.length === 0) return { type: "unknown", text: input };

  const hasUdhaar = has(toks, UDHAAR);
  const hasSold = has(toks, SOLD);
  const hasWeek = has(toks, WEEK);

  if (hasWeek) return { type: "query_week" };

  if (has(toks, STOCK_WORDS) && has(toks, LOW_WORDS)) return { type: "query_stock" };

  const paid =
    has(toks, PAID_STRONG) || (!hasUdhaar && has(toks, PAID_WEAK) && toks.includes("ne"));
  if (paid) {
    const customer = leadingName(toks);
    if (customer) return { type: "udhaar_paid", customer, amount: parseAmountTokens(toks) };
  }

  if (hasUdhaar) {
    const amount = parseAmountTokens(toks);
    const customer = leadingName(toks);
    if (customer && amount && amount > 0) return { type: "udhaar_add", customer, amount };
  }

  if (hasSold) {
    const qty = parseNum(toks.find((t) => parseNum(t) !== undefined) ?? "") ?? 1;
    const product = contentWords(toks);
    if (product) return { type: "sale", product: cap(product), qty };
  }

  // "doodh 12 litre nahi 10 hai": the number right before "hai" is the new stock.
  const isIdx = toks.findIndex((t) => IS.includes(t));
  if (isIdx > 0) {
    for (let i = isIdx - 1; i >= 0; i--) {
      const n = parseNum(toks[i]);
      if (n !== undefined) {
        const product = leadingName(toks);
        if (product) return { type: "stock_set", product, qty: n };
        break;
      }
    }
  }

  return { type: "unknown", text: input };
}
