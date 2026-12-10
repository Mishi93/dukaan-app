import { useState } from "react";
import { useT } from "../i18n";
import { useSettings, useUdhaar } from "../hooks";
import { addUdhaar, markPaid, removeRow } from "../lib/db";
import { isoDate } from "../lib/rules";
import { openReminder } from "../lib/actions";
import { normalizePhone } from "../lib/whatsapp";

const DAY = 86_400_000;

export default function Udhaar({ startOpen = false }: { startOpen?: boolean }) {
  const t = useT();
  const all = useUdhaar();
  const settings = useSettings();
  const open = all.filter((u) => !u.paid).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const total = open.reduce((s, u) => s + u.amount, 0);
  const today = isoDate(Date.now());

  const [form, setForm] = useState(startOpen);
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [dueOn, setDueOn] = useState(isoDate(Date.now() + 7 * DAY));
  const [warn, setWarn] = useState("");

  const add = async () => {
    if (!customer.trim() || !(Number(amount) > 0)) return;
    await addUdhaar({ customer: customer.trim(), phone, amount: Number(amount), givenOn: today, dueOn });
    setCustomer(""); setPhone(""); setAmount(""); setForm(false);
  };

  const remind = (id: string, channel: "wa" | "sms") => {
    const u = open.find((x) => x.id === id)!;
    setWarn(openReminder(u, settings.shopName, settings.lang, channel) ? "" : t("badPhone"));
  };

  return (
    <>
      <div className="card row between">
        <div>
          <div className="muted">{t("total")} {t("udhaar")}</div>
          <div className="big">Rs {total.toLocaleString("en-US")}</div>
        </div>
        <button className="btn" onClick={() => setForm(true)}>＋ {t("addUdhaar")}</button>
      </div>

      {warn && <p className="err">{warn}</p>}

      <div className="card">
        {open.length === 0 && <div className="muted">{t("noUdhaar")}</div>}
        {open.map((u) => (
          <div className="item" key={u.id}>
            <div className="row between">
              <b>{u.customer}</b>
              <b>Rs {u.amount.toLocaleString("en-US")}</b>
            </div>
            <div className="row between muted">
              <span>{t("due")}: {u.dueOn}</span>
              {u.dueOn < today ? <span className="tag bad">{t("overdue")}</span> : u.dueOn === today ? <span className="tag warn">{t("due")}</span> : null}
            </div>
            <div className="row" style={{ marginTop: 8, flexWrap: "wrap" }}>
              <button className="btn small" onClick={() => remind(u.id, "wa")}>💬 {t("remind")}</button>
              <button className="btn alt small" onClick={() => remind(u.id, "sms")}>✉ SMS</button>
              <button className="btn alt small" onClick={() => markPaid(u.id)}>✔ {t("paid")}</button>
              <button className="btn danger small" onClick={() => removeRow("udhaar", u.id)}>✕</button>
            </div>
            {!normalizePhone(u.phone) && <div className="muted">⚠ {t("badPhone")}</div>}
          </div>
        ))}
      </div>

      {form && (
        <div className="sheet-back" onClick={() => setForm(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <label>{t("customer")}</label>
            <input value={customer} onChange={(e) => setCustomer(e.target.value)} />
            <label>{t("phone")}</label>
            <input inputMode="tel" placeholder="03xx xxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <label>{t("amount")}</label>
            <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} />
            <label>{t("dueOn")}</label>
            <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn grow" onClick={add}>{t("save")}</button>
              <button className="btn alt" onClick={() => setForm(false)}>{t("cancel")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
