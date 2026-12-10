import { useEffect, useState } from "react";
import { LangContext, useT } from "./i18n";
import { useSettings } from "./hooks";
import Home from "./screens/Home";
import Stock from "./screens/Stock";
import Udhaar from "./screens/Udhaar";
import Week from "./screens/Week";
import Settings from "./screens/Settings";
import ScanReceipt from "./screens/ScanReceipt";
import VoiceSheet from "./screens/VoiceSheet";

type Tab = "home" | "stock" | "udhaar" | "week";
const TABS: { id: Tab; icon: string }[] = [
  { id: "home", icon: "🏠" },
  { id: "stock", icon: "📦" },
  { id: "udhaar", icon: "📒" },
  { id: "week", icon: "📊" },
];

function Shell() {
  const t = useT();
  const [tab, setTab] = useState<Tab>("home");
  const [scan, setScan] = useState(false);
  const [voice, setVoice] = useState(false);
  const [settings, setSettings] = useState(false);

  return (
    <div className="shell">
      <header className="top">
        <span>{t("app")}</span>
        <button aria-label={t("settings")} onClick={() => setSettings(true)}>⚙</button>
      </header>

      <main>
        {tab === "home" && <Home onScan={() => setScan(true)} onUdhaar={() => setTab("udhaar")} />}
        {tab === "stock" && <Stock onScan={() => setScan(true)} />}
        {tab === "udhaar" && <Udhaar />}
        {tab === "week" && <Week />}
      </main>

      <button className="fab" aria-label={t("mic")} onClick={() => setVoice(true)}>🎤</button>

      <nav className="tabs">
        {TABS.map((x) => (
          <button key={x.id} className={tab === x.id ? "active" : ""} onClick={() => setTab(x.id)}>
            <span className="ico">{x.icon}</span>
            {t(x.id)}
          </button>
        ))}
      </nav>

      {scan && <ScanReceipt onClose={() => setScan(false)} />}
      {voice && <VoiceSheet onClose={() => setVoice(false)} />}
      {settings && <Settings onClose={() => setSettings(false)} />}
    </div>
  );
}

export default function App() {
  const { lang } = useSettings();

  useEffect(() => {
    const el = document.documentElement;
    el.lang = lang === "ur" ? "ur" : "en";
    el.dir = lang === "ur" ? "rtl" : "ltr";
    // Ask the browser not to evict our database under storage pressure.
    void navigator.storage?.persist?.();
  }, [lang]);

  return (
    <LangContext.Provider value={lang}>
      <Shell />
    </LangContext.Provider>
  );
}
