import { createContext, useContext } from "react";
import type { Lang } from "./lib/types";

type Dict = Record<string, { ur: string; rur: string }>;

const D = {
  app: { ur: "دکان AI", rur: "Dukaan AI" },
  home: { ur: "آج", rur: "Aaj" },
  stock: { ur: "اسٹاک", rur: "Stock" },
  udhaar: { ur: "ادھار", rur: "Udhaar" },
  week: { ur: "ہفتہ", rur: "Hafta" },
  settings: { ur: "سیٹنگ", rur: "Setting" },
  save: { ur: "محفوظ کریں", rur: "Save karein" },
  cancel: { ur: "منسوخ", rur: "Cancel" },
  confirm: { ur: "ٹھیک ہے", rur: "Theek hai" },
  delete: { ur: "ہٹائیں", rur: "Hatayein" },
  back: { ur: "واپس", rur: "Wapis" },
  loading: { ur: "انتظار کریں…", rur: "Intezar karein…" },

  // voice
  mic: { ur: "بولیں", rur: "Bolein" },
  heard: { ur: "میں نے سنا", rur: "Maine suna" },
  heardHint: { ur: "غلط ہو تو ٹھیک کر لیں", rur: "Galat ho to theek kar lein" },
  typeCmd: { ur: "یا یہاں لکھیں", rur: "Ya yahan likhein" },
  understand: { ur: "سمجھیں", rur: "Samjhein" },
  notUnderstood: { ur: "سمجھ نہیں آیا۔ مثال: احمد 1500 ادھار", rur: "Samajh nahi aaya. Misaal: Ahmed 1500 udhaar" },
  voiceFail: { ur: "آواز نہیں پہچانی گئی۔ دوبارہ کوشش کریں یا لکھیں۔", rur: "Awaz nahi pehchani gayi. Dobara koshish karein ya likhein." },
  done: { ur: "ہو گیا", rur: "Ho gaya" },
  askUdhaarAdd: { ur: "ادھار درج کریں؟", rur: "Udhaar darj karein?" },
  askUdhaarPaid: { ur: "ادھار ادا ہو گیا؟", rur: "Udhaar ada ho gaya?" },
  askStockSet: { ur: "اسٹاک ٹھیک کریں؟", rur: "Stock theek karein?" },
  askSale: { ur: "بکری درج کریں؟", rur: "Bikri darj karein?" },
  noPending: { ur: "اس نام کا کوئی ادھار باقی نہیں", rur: "Is naam ka koi udhaar baqi nahi" },
  noProduct: { ur: "یہ چیز اسٹاک میں نہیں ملی", rur: "Yeh cheez stock mein nahi mili" },

  // home
  dueToday: { ur: "آج یاد دہانی بھیجیں", rur: "Aaj yaad dehani bhejein" },
  nothingDue: { ur: "آج کوئی ادھار واجب نہیں", rur: "Aaj koi udhaar wajib nahi" },
  lowStockTitle: { ur: "جلد ختم ہونے والا مال", rur: "Jald khatam hone wala maal" },
  allGood: { ur: "سب ٹھیک ہے", rur: "Sab theek hai" },
  scanReceipt: { ur: "پرچی کی تصویر", rur: "Parchi ki tasveer" },
  quickSale: { ur: "بکری لکھیں", rur: "Bikri likhein" },
  amount: { ur: "رقم (روپے)", rur: "Raqam (rupay)" },
  qty: { ur: "مقدار", rur: "Miqdar" },
  product: { ur: "چیز", rur: "Cheez" },
  pickProduct: { ur: "چیز چنیں", rur: "Cheez chunein" },
  sold: { ur: "بیچا", rur: "Becha" },
  speakIt: { ur: "سنیں", rur: "Suno" },
  noVoice: { ur: "اردو آواز نہیں ملی۔ فون میں اردو وائس انسٹال کریں۔", rur: "Urdu awaz nahi mili. Phone mein Urdu voice install karein." },
  installVoice: { ur: "اردو آواز انسٹال کریں", rur: "Urdu voice install karein" },

  // stock
  addProduct: { ur: "نئی چیز", rur: "Nayi cheez" },
  name: { ur: "نام", rur: "Naam" },
  unit: { ur: "اکائی", rur: "Unit" },
  reorder: { ur: "کم از کم مقدار", rur: "Kam az kam miqdar" },
  noProducts: { ur: "ابھی کوئی چیز نہیں۔ پرچی کی تصویر لیں یا نئی چیز ڈالیں۔", rur: "Abhi koi cheez nahi. Parchi ki tasveer lein ya nayi cheez dalein." },
  daysLeft: { ur: "دن کا مال", rur: "din ka maal" },

  // receipt
  takePhoto: { ur: "تصویر لیں", rur: "Tasveer lein" },
  pickPhoto: { ur: "گیلری سے چنیں", rur: "Gallery se chunein" },
  reading: { ur: "پرچی پڑھ رہا ہوں…", rur: "Parchi parh raha hoon…" },
  checkLines: { ur: "ہر لائن چیک کریں۔ پیلی لائنیں شاید غلط ہیں۔", rur: "Har line check karein. Peeli lines shayad galat hain." },
  noLines: { ur: "کوئی چیز نہیں ملی۔ صاف تصویر دوبارہ لیں۔", rur: "Koi cheez nahi mili. Saaf tasveer dobara lein." },
  addToStock: { ur: "اسٹاک میں ڈالیں", rur: "Stock mein dalein" },
  addedToStock: { ur: "اسٹاک میں ڈال دیا", rur: "Stock mein dal diya" },
  rawText: { ur: "پڑھا ہوا متن", rur: "Parha hua matan" },
  ocrFail: { ur: "پرچی نہیں پڑھ سکا۔", rur: "Parchi nahi parh saka." },

  // udhaar
  addUdhaar: { ur: "نیا ادھار", rur: "Naya udhaar" },
  customer: { ur: "گاہک کا نام", rur: "Customer ka naam" },
  phone: { ur: "فون نمبر", rur: "Phone number" },
  dueOn: { ur: "ادائیگی کی تاریخ", rur: "Ada karne ki tareekh" },
  remind: { ur: "یاد دہانی", rur: "Yaad dehani" },
  paid: { ur: "ادا ہو گیا", rur: "Ada ho gaya" },
  overdue: { ur: "تاریخ گزر گئی", rur: "Tareekh guzar gayi" },
  due: { ur: "تاریخ", rur: "Tareekh" },
  total: { ur: "کل", rur: "Kul" },
  noUdhaar: { ur: "کوئی ادھار باقی نہیں", rur: "Koi udhaar baqi nahi" },
  badPhone: { ur: "درست فون نمبر ڈالیں (03xx…)", rur: "Sahi phone number dalein (03xx…)" },
  sentAsk: { ur: "کیا ادا ہو گیا؟", rur: "Kya ada ho gaya?" },
  sendSms: { ur: "SMS بھیجیں", rur: "SMS bhejein" },

  // week
  weekTitle: { ur: "اس ہفتے کا حساب", rur: "Is hafte ka hisaab" },
  noSales: { ur: "اس ہفتے کوئی بکری نہیں", rur: "Is hafte koi bikri nahi" },
  topItems: { ur: "زیادہ بکنے والی چیزیں", rur: "Zyada bikne wali cheezein" },
  topUdhaar: { ur: "سب سے زیادہ ادھار", rur: "Sab se zyada udhaar" },
  sales: { ur: "بکری", rur: "Bikri" },

  // settings
  language: { ur: "زبان", rur: "Zubaan" },
  shopName: { ur: "دکان کا نام", rur: "Dukaan ka naam" },
  privacy: { ur: "آپ کا سارا ڈیٹا صرف اسی فون میں ہے۔", rur: "Aap ka sara data sirf isi phone mein hai." },
  syncTitle: { ur: "بیک اپ (اختیاری)", rur: "Backup (ikhtiyari)" },
  syncHelp: { ur: "فون کھو جائے تو ڈیٹا واپس لانے کے لیے۔ ڈیٹا انکرپٹ ہو کر جاتا ہے۔", rur: "Phone kho jaye to data wapis lane ke liye. Data encrypt ho kar jata hai." },
  serverUrl: { ur: "سرور کا پتہ", rur: "Server ka pata" },
  enableBackup: { ur: "بیک اپ چالو کریں", rur: "Backup chalu karein" },
  restore: { ur: "ریکوری کوڈ سے بحال کریں", rur: "Recovery code se bahal karein" },
  recoveryCode: { ur: "ریکوری کوڈ", rur: "Recovery code" },
  saveCode: { ur: "یہ کوڈ کہیں لکھ لیں۔ اس کے بغیر ڈیٹا واپس نہیں آئے گا۔", rur: "Yeh code kahin likh lein. Iske baghair data wapis nahi aayega." },
  syncNow: { ur: "ابھی بیک اپ کریں", rur: "Abhi backup karein" },
  synced: { ur: "بیک اپ مکمل", rur: "Backup mukammal" },
  syncFail: { ur: "بیک اپ نہیں ہو سکا", rur: "Backup nahi ho saka" },
} satisfies Dict;

export type Key = keyof typeof D;

export const LangContext = createContext<Lang>("rur");

export function useT() {
  const lang = useContext(LangContext);
  return (k: Key) => D[k][lang];
}

export const useLang = () => useContext(LangContext);
