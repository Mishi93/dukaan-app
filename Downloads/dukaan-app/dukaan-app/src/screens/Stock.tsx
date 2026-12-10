import { useState } from "react";
import { useT } from "../i18n";
import { useProducts, useSales } from "../hooks";
import { db, moveStock, newId, now, removeRow } from "../lib/db";
import { lowStock } from "../lib/rules";
import type { Product } from "../lib/types";

const EMPTY: Product = { id: "", name: "", unit: "pcs", qty: 0, reorderLevel: 0, updated_at: 0, deleted: false };

export default function Stock({ onScan }: { onScan: () => void }) {
  const t = useT();
  const products = useProducts();
  const sales = useSales();
  const [edit, setEdit] = useState<Product | null>(null);
  const flagged = new Map(lowStock(products, sales, Date.now()).map((i) => [i.product.id, i]));

  const save = async () => {
    if (!edit || !edit.name.trim()) return;
    await db.products.put({ ...edit, id: edit.id || newId(), name: edit.name.trim(), updated_at: now() });
    setEdit(null);
  };

  return (
    <>
      <div className="btns" style={{ marginBottom: 12 }}>
        <button className="btn" onClick={onScan}>📷 {t("scanReceipt")}</button>
        <button className="btn alt" onClick={() => setEdit({ ...EMPTY })}>＋ {t("addProduct")}</button>
      </div>

      <div className="card">
        {products.length === 0 && <div className="muted">{t("noProducts")}</div>}
        {products.map((p) => {
          const f = flagged.get(p.id);
          return (
            <div className="item row between" key={p.id}>
              <div className="grow" onClick={() => setEdit(p)}>
                <b>{p.name}</b>
                <div className="muted">
                  {p.unit}
                  {f && <span className="tag warn" style={{ marginInlineStart: 8 }}>
                    {f.daysLeft !== null ? `~${Math.max(0, Math.floor(f.daysLeft))} ${t("daysLeft")}` : "⚠"}
                  </span>}
                </div>
              </div>
              <div className="stepper">
                <button onClick={() => moveStock(p.id, -1, "adjust")}>−</button>
                <span className="val">{p.qty}</span>
                <button onClick={() => moveStock(p.id, 1, "adjust")}>+</button>
              </div>
            </div>
          );
        })}
      </div>

      {edit && (
        <div className="sheet-back" onClick={() => setEdit(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <label>{t("name")}</label>
            <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <div className="grid3" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
              <div>
                <label>{t("unit")}</label>
                <input value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })} />
              </div>
              <div>
                <label>{t("qty")}</label>
                <input inputMode="decimal" value={edit.qty} onChange={(e) => setEdit({ ...edit, qty: Number(e.target.value) || 0 })} />
              </div>
              <div>
                <label>{t("reorder")}</label>
                <input inputMode="decimal" value={edit.reorderLevel} onChange={(e) => setEdit({ ...edit, reorderLevel: Number(e.target.value) || 0 })} />
              </div>
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn grow" onClick={save}>{t("save")}</button>
              {edit.id && (
                <button className="btn danger" onClick={async () => { await removeRow("products", edit.id); setEdit(null); }}>
                  {t("delete")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
