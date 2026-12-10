// Every synced row carries `updated_at` (epoch ms) and `deleted`, matching the FastAPI sync server.
export interface Synced {
  id: string; // client-generated UUID
  updated_at: number;
  deleted: boolean;
}

export interface Product extends Synced {
  name: string;
  unit: string; // kg, litre, pcs, packet ...
  qty: number;
  reorderLevel: number; // warn when qty <= this (0 = rely on days-left only)
}

export interface StockMove extends Synced {
  productId: string;
  delta: number; // + purchase / - sale or damage
  kind: "purchase" | "sale" | "adjust";
  at: number;
  price?: number; // line price on purchase receipts
}

export interface Sale extends Synced {
  productId: string;
  qty: number;
  amount: number; // PKR, 0 if not entered
  at: number;
}

export interface Udhaar extends Synced {
  customer: string;
  phone: string; // as typed; normalised when building a WhatsApp link
  amount: number;
  givenOn: string; // YYYY-MM-DD
  dueOn: string; // YYYY-MM-DD
  paid: boolean;
  paidAt?: number;
}

export type Lang = "ur" | "rur"; // Urdu script / Roman Urdu

export interface Settings {
  id: "main";
  lang: Lang;
  shopName: string;
  syncUrl: string; // empty = sync off (default)
  recoveryCode: string;
  token: string;
  pullCursor: number;
  lastPushedAt: number;
}

export interface ReceiptLine {
  name: string;
  qty: number;
  unit: string;
  price?: number;
  confidence: "high" | "low";
  raw: string;
}
