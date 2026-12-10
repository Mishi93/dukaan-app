// Small text helpers shared by the receipt and voice parsers.

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩"; // used in Arabic
const EXT_ARABIC_INDIC = "۰۱۲۳۴۵۶۷۸۹"; // used in Urdu

/** Convert Urdu/Arabic digits to ASCII so numbers parse uniformly. */
export function normDigits(s: string): string {
  return s.replace(/[٠-٩۰-۹]/g, (c) => {
    const i = ARABIC_INDIC.indexOf(c);
    return String(i >= 0 ? i : EXT_ARABIC_INDIC.indexOf(c));
  });
}

/** Common Roman Urdu / Urdu number words, enough for spoken quantities and amounts. */
const WORDS: Record<string, number> = {
  ek: 1, aik: 1, ایک: 1,
  do: 2, دو: 2,
  teen: 3, تین: 3,
  char: 4, chaar: 4, چار: 4,
  panch: 5, paanch: 5, پانچ: 5,
  chhe: 6, chey: 6, چھ: 6,
  saat: 7, سات: 7,
  aath: 8, آٹھ: 8,
  nau: 9, نو: 9,
  das: 10, دس: 10,
  bees: 20, بیس: 20,
  tees: 30, تیس: 30,
  chalis: 40, chaalis: 40, چالیس: 40,
  pachas: 50, پچاس: 50,
  sau: 100, سو: 100,
  hazar: 1000, hazaar: 1000, ہزار: 1000,
};

export function wordToNumber(w: string): number | undefined {
  return WORDS[w.toLowerCase()];
}

/**
 * Parse a number token: "1,500", "1500", "١٥٠٠", or a number word ("hazar").
 * Handles "2 hazar" / "do hazar" via parseAmountTokens.
 */
export function parseNum(tok: string): number | undefined {
  const t = normDigits(tok).replace(/,/g, "");
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  return wordToNumber(tok);
}

/** "2 hazar" -> 2000, "do hazar paanch sau" -> 2500, "1500" -> 1500 */
export function parseAmountTokens(tokens: string[]): number | undefined {
  let total = 0;
  let cur = 0;
  let found = false;
  for (const tok of tokens) {
    const n = parseNum(tok);
    if (n === undefined) continue;
    found = true;
    if (n === 100 || n === 1000) {
      total += (cur || 1) * n;
      cur = 0;
    } else {
      cur += n;
    }
  }
  return found ? total + cur : undefined;
}

export const stripPunct = (s: string) =>
  s.replace(/[.,!?؟،:;"'()]/g, (c) => (c === "," ? c : " ")).replace(/\s+/g, " ").trim();
