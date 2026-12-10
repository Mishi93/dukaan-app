import type { Lang, Udhaar } from "./types";

/** Normalise a Pakistani mobile number to international digits (923001234567). */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/[^\d]/g, "");
  if (d.startsWith("0092")) d = d.slice(2);
  else if (d.startsWith("0")) d = "92" + d.slice(1);
  else if (d.length === 10 && d.startsWith("3")) d = "92" + d;
  return /^923\d{9}$/.test(d) ? d : null;
}

/** A polite, short reminder. The shopkeeper reads it and taps Send in their own WhatsApp. */
export function reminderText(u: Pick<Udhaar, "customer" | "amount" | "givenOn">, shop: string, lang: Lang): string {
  const amt = Math.round(u.amount).toLocaleString("en-US");
  const from = shop ? ` ${shop} se` : "";
  if (lang === "ur") {
    return `السلام علیکم ${u.customer} بھائی، ${shop ? shop + " کی طرف سے " : ""}ایک یاد دہانی: آپ کے ${amt} روپے ادھار باقی ہیں (${u.givenOn} سے)۔ جب سہولت ہو ادا کر دیجیے گا۔ شکریہ!`;
  }
  return `Assalam-o-alaikum ${u.customer} bhai,${from} ek yaad dehani: aap ke ${amt} rupay udhaar baqi hain (${u.givenOn} se). Jab sahulat ho ada kar dijiyega. Shukriya!`;
}

export function waLink(phone: string, text: string): string | null {
  const n = normalizePhone(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}

/** Fallback when WhatsApp is not installed. */
export function smsLink(phone: string, text: string): string | null {
  const n = normalizePhone(phone);
  return n ? `sms:+${n}?body=${encodeURIComponent(text)}` : null;
}
