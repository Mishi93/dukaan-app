import { useState } from "react";
import { useLang, useT } from "../i18n";
import { useProducts, useSales, useUdhaar } from "../hooks";
import { weeklySummary } from "../lib/rules";
import { summaryText } from "../lib/speakText";
import { installUrduVoice, speak } from "../lib/voice";

export default function Week() {
  const t = useT();
  const lang = useLang();
  const s = weeklySummary(useSales(), useProducts(), useUdhaar(), Date.now());
  const text = summaryText(s, lang);
  const [noVoice, setNoVoice] = useState(false);

  return (
    <>
      <div className="card">
        <h2>📊 {t("weekTitle")}</h2>
        <div className="big">Rs {s.total.toLocaleString("en-US")}</div>
        <div className="muted">{s.salesCount === 0 ? t("noSales") : `${s.salesCount} ${t("sales")}`}</div>
        <button className="btn" style={{ width: "100%", marginTop: 12 }} onClick={async () => setNoVoice(!(await speak(text)).ok)}>
          🔊 {t("speakIt")}
        </button>
        {noVoice && (
          <p className="err">
            {t("noVoice")} <button className="btn small alt" onClick={installUrduVoice}>{t("installVoice")}</button>
          </p>
        )}
      </div>

      {s.topItems.length > 0 && (
        <div className="card">
          <h2>{t("topItems")}</h2>
          {s.topItems.map((i, k) => (
            <div className="item row between" key={i.name}>
              <span>{k + 1}. {i.name}</span>
              <b>{i.qty} {i.unit}</b>
            </div>
          ))}
        </div>
      )}

      {s.topUdhaar.length > 0 && (
        <div className="card">
          <h2>{t("topUdhaar")}</h2>
          {s.topUdhaar.map((u) => (
            <div className="item row between" key={u.customer}>
              <span>{u.customer}</span>
              <b>Rs {u.amount.toLocaleString("en-US")}</b>
            </div>
          ))}
          <div className="muted">{t("total")}: Rs {s.udhaarOutstanding.toLocaleString("en-US")}</div>
        </div>
      )}

      <div className="card muted">{text}</div>
    </>
  );
}
