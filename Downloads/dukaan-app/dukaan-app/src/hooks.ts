import { useLiveQuery } from "dexie-react-hooks";
import { db, DEFAULT_SETTINGS } from "./lib/db";
import type { Product, Sale, Settings, Udhaar } from "./lib/types";

export const useProducts = (): Product[] =>
  useLiveQuery(() => db.products.filter((p) => !p.deleted).sortBy("name"), []) ?? [];

export const useSales = (): Sale[] => useLiveQuery(() => db.sales.filter((s) => !s.deleted).toArray(), []) ?? [];

export const useUdhaar = (): Udhaar[] =>
  useLiveQuery(() => db.udhaar.filter((u) => !u.deleted).toArray(), []) ?? [];

export const useSettings = (): Settings =>
  useLiveQuery(async () => (await db.settings.get("main")) ?? DEFAULT_SETTINGS, []) ?? DEFAULT_SETTINGS;
