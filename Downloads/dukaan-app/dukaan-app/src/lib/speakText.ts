import type { Lang } from "./types";
import type { LowStockItem, WeeklySummary } from "./rules";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** Text for the weekly spoken summary. TTS reads this aloud; the screen shows it too. */
export function summaryText(s: WeeklySummary, lang: Lang): string {
  if (lang === "ur") {
    const parts: string[] = [];
    parts.push(
      s.salesCount === 0
        ? "اس ہفتے کوئی بکری درج نہیں ہوئی۔"
        : s.total > 0
          ? `اس ہفتے آپ نے کل ${fmt(s.total)} روپے کا سامان بیچا۔`
          : `اس ہفتے ${s.salesCount} بکری درج ہوئیں، مگر رقم درج نہیں کی گئی۔`
    );
    if (s.topItems.length)
      parts.push(`سب سے زیادہ بکنے والی چیزیں: ${s.topItems.map((i) => `${i.name} ${i.qty} ${i.unit}`).join("، ")}۔`);
    if (s.topUdhaar.length)
      parts.push(
        `سب سے زیادہ ادھار: ${s.topUdhaar.map((u) => `${u.customer} کے ${fmt(u.amount)} روپے`).join("، ")}۔ کل ادھار ${fmt(s.udhaarOutstanding)} روپے ہے۔`
      );
    return parts.join(" ");
  }

  const parts: string[] = [];
  parts.push(
    s.salesCount === 0
      ? "Is hafte koi bikri darj nahi hui."
      : s.total > 0
        ? `Is hafte aap ne kul ${fmt(s.total)} rupay ka saman becha.`
        : `Is hafte ${s.salesCount} bikri darj hui, magar raqam darj nahi ki gayi.`
  );
  if (s.topItems.length)
    parts.push(`Sab se zyada bikne wali cheezein: ${s.topItems.map((i) => `${i.name} ${i.qty} ${i.unit}`).join(", ")}.`);
  if (s.topUdhaar.length)
    parts.push(
      `Sab se zyada udhaar: ${s.topUdhaar.map((u) => `${u.customer} ke ${fmt(u.amount)} rupay`).join(", ")}. Kul udhaar ${fmt(s.udhaarOutstanding)} rupay hai.`
    );
  return parts.join(" ");
}

export function lowStockText(items: LowStockItem[], lang: Lang): string {
  if (items.length === 0)
    return lang === "ur" ? "کوئی چیز ختم ہونے والی نہیں۔" : "Koi cheez khatam hone wali nahi.";
  const list = items.slice(0, 5).map((i) => {
    const d = i.daysLeft === null ? null : Math.max(0, Math.floor(i.daysLeft));
    return lang === "ur"
      ? `${i.product.name}${d === null ? ` (${i.product.qty} ${i.product.unit} باقی)` : ` (تقریباً ${d} دن کا مال)`}`
      : `${i.product.name}${d === null ? ` (${i.product.qty} ${i.product.unit} baqi)` : ` (taqreeban ${d} din ka maal)`}`;
  });
  return lang === "ur"
    ? `یہ چیزیں جلد ختم ہو جائیں گی: ${list.join("، ")}۔`
    : `Yeh cheezein jald khatam ho jayengi: ${list.join(", ")}.`;
}
