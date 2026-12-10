import { useState } from "react";
import { useT } from "../i18n";
import { useSettings } from "../hooks";
import { saveSettings } from "../lib/db";
import { enableSync, restoreSync, syncNow } from "../lib/sync";
import type { Lang } from "../lib/types";

export default function Settings({ onClose }: { onClose: () => void }) {
  const t = useT();
  const s = useSettings();
  const [url, setUrl] = useState("");
  const [code, setCode] = useState("");
  const [shownCode, setShownCode] = useState("");
  const [status, setStatus] = useState("");
  const server = url || s.syncUrl;

  const run = async (fn: () => Promise<void>) => {
    setStatus(t("loading"));
    try {
      await fn();
    } catch {
      setStatus(t("syncFail"));
    }
  };

  return (
    <div className="sheet-back">
      <div className="sheet" style={{ height: "96%", maxHeight: "96%" }}>
        <div className="row between">
          <h2 style={{ margin: 0 }}>⚙ {t("settings")}</h2>
          <button className="btn alt small" onClick={onClose}>✕</button>
        </div>

        <label>{t("language")}</label>
        <div className="btns">
          {(["ur", "rur"] as Lang[]).map((l) => (
            <button key={l} className={`btn ${s.lang === l ? "" : "alt"}`} onClick={() => saveSettings({ lang: l })}>
              {l === "ur" ? "اردو" : "Roman Urdu"}
            </button>
          ))}
        </div>

        <label>{t("shopName")}</label>
        <input value={s.shopName} onChange={(e) => saveSettings({ shopName: e.target.value })} />
        <p className="muted">🔒 {t("privacy")}</p>

        <div className="card" style={{ marginTop: 12, background: "#f1f5f4" }}>
          <h2>☁ {t("syncTitle")}</h2>
          <p className="muted">{t("syncHelp")}</p>
          <label>{t("serverUrl")}</label>
          <input dir="ltr" placeholder="https://…" value={server} onChange={(e) => setUrl(e.target.value)} />

          {!s.token ? (
            <>
              <button
                className="btn"
                style={{ width: "100%", marginTop: 10 }}
                disabled={!server}
                onClick={() => run(async () => { setShownCode(await enableSync(server)); setStatus(""); })}
              >
                {t("enableBackup")}
              </button>
              <label>{t("recoveryCode")}</label>
              <input dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} />
              <button
                className="btn alt"
                style={{ width: "100%", marginTop: 10 }}
                disabled={!server || !code}
                onClick={() => run(async () => { await restoreSync(server, code); await syncNow(); setStatus(t("synced")); })}
              >
                {t("restore")}
              </button>
            </>
          ) : (
            <button
              className="btn"
              style={{ width: "100%", marginTop: 10 }}
              onClick={() => run(async () => { await syncNow(); setStatus(t("synced")); })}
            >
              {t("syncNow")}
            </button>
          )}

          {(shownCode || s.recoveryCode) && (
            <div style={{ marginTop: 12 }}>
              <label>{t("recoveryCode")}</label>
              <pre className="raw" style={{ fontSize: 16 }}>{shownCode || s.recoveryCode}</pre>
              <p className="err">{t("saveCode")}</p>
            </div>
          )}
          {status && <p>{status}</p>}
        </div>
      </div>
    </div>
  );
}
