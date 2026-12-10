import { useEffect, useRef, useState } from "react";
import { useLang, useT, type Key } from "../i18n";
import { executeIntent } from "../lib/actions";
import { parseIntent, type Intent } from "../lib/intent";
import { listen, speak } from "../lib/voice";

const ASK: Partial<Record<Intent["type"], Key>> = {
  udhaar_add: "askUdhaarAdd",
  udhaar_paid: "askUdhaarPaid",
  stock_set: "askStockSet",
  sale: "askSale",
};

function describe(i: Intent): string {
  switch (i.type) {
    case "udhaar_add": return `${i.customer} — Rs ${i.amount.toLocaleString("en-US")}`;
    case "udhaar_paid": return `${i.customer}${i.amount ? ` — Rs ${i.amount.toLocaleString("en-US")}` : ""}`;
    case "stock_set": return `${i.product} → ${i.qty}`;
    case "sale": return `${i.product} × ${i.qty}`;
    default: return "";
  }
}

/** Voice command flow: listen -> show transcript (editable) -> show what will happen -> confirm. */
export default function VoiceSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const [text, setText] = useState("");
  const [listening, setListening] = useState(true);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const textRef = useRef("");
  textRef.current = text;
  const intent = text ? parseIntent(text) : null;

  const hear = async () => {
    setError("");
    setListening(true);
    const r = await listen();
    setListening(false);
    if (r.ok) setText(r.text);
    else if (!textRef.current) setError(t("voiceFail")); // don't nag if they already typed a command
  };

  useEffect(() => {
    void hear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirm = async () => {
    if (!intent) return;
    const r = await executeIntent(intent, lang);
    if (r.ok) {
      setResult(r.message);
      if (r.speak) void speak(r.speak);
      else setTimeout(onClose, 1200);
    } else {
      setError(r.reason === "no-pending" ? t("noPending") : r.reason === "no-product" ? t("noProduct") : t("notUnderstood"));
    }
  };

  const isQuery = intent && (intent.type === "query_week" || intent.type === "query_stock");

  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>🎤 {listening ? t("mic") + "…" : t("heard")}</h2>

        <label>{t("heardHint")}</label>
        <input value={text} onChange={(e) => { setText(e.target.value); setResult(""); setError(""); }} placeholder={t("typeCmd")} />

        {intent && intent.type !== "unknown" && !result && (
          <div className="card" style={{ background: "#e6efed", marginTop: 12 }}>
            {!isQuery && (
              <>
                <div className="muted">{t(ASK[intent.type] ?? "confirm")}</div>
                <div className="big">{describe(intent)}</div>
              </>
            )}
            <button className="btn" style={{ width: "100%", marginTop: 10 }} onClick={confirm}>
              {isQuery ? t("understand") : t("confirm")}
            </button>
          </div>
        )}

        {intent?.type === "unknown" && <p className="muted">{t("notUnderstood")}</p>}
        {result && <p><b>✅ {result}</b></p>}
        {error && <p className="err">{error}</p>}

        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn alt grow" onClick={hear} disabled={listening}>🎤 {t("mic")}</button>
          <button className="btn alt" onClick={onClose}>{t("done")}</button>
        </div>
      </div>
    </div>
  );
}
