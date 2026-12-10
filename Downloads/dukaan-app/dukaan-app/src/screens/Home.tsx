import { useState } from "react";
import { useT, useLang } from "../i18n";
import { useProducts, useSales, useSettings, useUdhaar } from "../hooks";
import { isDue, isoDate, lowStock } from "../lib/rules";
import { lowStockText } from "../lib/speakText";
import { recordSale } from "../lib/db";
import { openReminder } from "../lib/actions";
import { installUrduVoice, speak } from "../lib/voice";

export default function Home({ onScan, onUdhaar }: { onScan: () => void; onUdhaar: () => void }) {
  const t = useT();
  const lang = useLang();
  const products = useProducts();
  const sales = useSales();
  const udhaar = useUdhaar();
  const settings = useSettings();
  const [noVoice, setNoVoice] = useState(false);
  const [msg, setMsg] = useState("");

  const today = isoDate(Date.now());
  const due = udhaar.filter((u) => isDue(u, today)).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const low = lowStock(products, sales, Date.now());

  const [pid, setPid] = useState("");
  const [qty, setQty] = useState(1);
  const [amount, setAmount] = useState("");

  const sell = async () => {
    if (!pid) return;
    await recordSale(pid, qty, Number(amount) || 0);
    setQty(1);
    setAmount("");
    setMsg(t("done"));
    setTimeout(() => setMsg(""), 1500);
  };

  const say = async () => {
    const r = await speak(lowStockText(low, lang));
    if (!r.ok) setNoVoice(true);
  };

  return (
    <>
      <div className="btns" style={{ marginBottom: 12 }}>
        <button className="btn" onClick={onScan}>📷 {t("scanReceipt")}</button>
        <button className="btn alt" onClick={onUdhaar}>＋ {t("addUdhaar")}</button>
      </div>

      <div className="card">
        <h2>🔔 {t("dueToday")}</h2>
        {due.length === 0 && <div className="muted">{t("nothingDue")}</div>}
        {due.map((u) => (
          <div className="item row between" key={u.id}>
            <div className="grow">
              <b>{u.customer}</b>
              <div className="muted">Rs {u.amount.toLocaleString("en-US")} · {u.dueOn}</div>
            </div>
            <button
              className="btn small"
              onClick={() => (openReminder(u, settings.shopName, settings.lang) ? null : onUdhaar())}
            >
              {t("remind")}
            </button>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="row between">
          <h2>📦 {t("lowStockTitle")}</h2>
          <button className="btn alt small" onClick={say}>🔊 {t("speakIt")}</button>
        </div>
        {noVoice && (
          <div className="err">
            {t("noVoice")} <button className="btn small alt" onClick={installUrduVoice}>{t("installVoice")}</button>
          </div>
        )}
        {low.length === 0 && <div className="muted">{t("allGood")}</div>}
        {low.map((i) => (
          <div className="item row between" key={i.product.id}>
            <b>{i.product.name}</b>
            <span className="tag warn">
              {i.product.qty} {i.product.unit}
              {i.daysLeft !== null && ` · ~${Math.max(0, Math.floor(i.daysLeft))} ${t("daysLeft")}`}
            </span>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>💰 {t("quickSale")}</h2>
        <select value={pid} onChange={(e) => setPid(e.target.value)}>
          <option value="">{t("pickProduct")}</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>{p.name} ({p.qty} {p.unit})</option>
          ))}
        </select>
        <div className="row" style={{ marginTop: 8 }}>
          <div className="stepper">
            <button onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
            <span className="val">{qty}</span>
            <button onClick={() => setQty(qty + 1)}>+</button>
          </div>
          <input
            className="grow"
            inputMode="numeric"
            placeholder={t("amount")}
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
          />
        </div>
        <button className="btn" style={{ width: "100%", marginTop: 10 }} disabled={!pid} onClick={sell}>
          {msg || t("sold")}
        </button>
      </div>
    </>
  );
}
