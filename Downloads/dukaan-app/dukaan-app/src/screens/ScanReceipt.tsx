import { useRef, useState } from "react";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { Capacitor } from "@capacitor/core";
import { useT } from "../i18n";
import { findOrCreateProduct, moveStock } from "../lib/db";
import { recognizeReceipt } from "../lib/ocr";
import { parseReceipt } from "../lib/receiptParser";
import type { ReceiptLine } from "../lib/types";

type Step = "pick" | "reading" | "review" | "saved";

export default function ScanReceipt({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [step, setStep] = useState<Step>("pick");
  const [progress, setProgress] = useState(0);
  const [lines, setLines] = useState<ReceiptLine[]>([]);
  const [raw, setRaw] = useState("");
  const [showRaw, setShowRaw] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const process = async (blob: Blob) => {
    setError("");
    setStep("reading");
    setProgress(0);
    try {
      const text = await recognizeReceipt(blob, setProgress);
      setRaw(text);
      setLines(parseReceipt(text));
      setStep("review");
    } catch {
      setError(t("ocrFail"));
      setStep("pick");
    }
  };

  const fromCamera = async (source: CameraSource) => {
    if (!Capacitor.isNativePlatform()) return fileRef.current?.click();
    try {
      const photo = await Camera.getPhoto({ quality: 90, resultType: CameraResultType.Uri, source, correctOrientation: true });
      if (photo.webPath) await process(await (await fetch(photo.webPath)).blob());
    } catch {
      /* user cancelled */
    }
  };

  const update = (i: number, patch: Partial<ReceiptLine>) =>
    setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch, confidence: "high" } : l)));

  const save = async () => {
    for (const l of lines) {
      if (!l.name.trim() || !(l.qty > 0)) continue;
      const p = await findOrCreateProduct(l.name, l.unit);
      await moveStock(p.id, l.qty, "purchase", l.price);
    }
    setStep("saved");
  };

  return (
    <div className="sheet-back">
      <div className="sheet" style={{ maxHeight: "96%", height: "96%" }}>
        <div className="row between">
          <h2 style={{ margin: 0 }}>📷 {t("scanReceipt")}</h2>
          <button className="btn alt small" onClick={onClose}>✕</button>
        </div>

        {step === "pick" && (
          <>
            {error && <p className="err">{error}</p>}
            <div className="btns" style={{ marginTop: 16 }}>
              <button className="btn" onClick={() => fromCamera(CameraSource.Camera)}>📷 {t("takePhoto")}</button>
              <button className="btn alt" onClick={() => fromCamera(CameraSource.Photos)}>🖼 {t("pickPhoto")}</button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => e.target.files?.[0] && process(e.target.files[0])}
            />
          </>
        )}

        {step === "reading" && (
          <div style={{ marginTop: 24 }}>
            <div>{t("reading")}</div>
            <div className="progress"><div style={{ width: `${Math.round(progress * 100)}%` }} /></div>
          </div>
        )}

        {step === "review" && (
          <>
            <p className="muted">{lines.length ? t("checkLines") : t("noLines")}</p>
            {lines.map((l, i) => (
              <div key={i} className={l.confidence === "low" ? "line-low" : ""} style={{ marginBottom: 8 }}>
                <div className="grid3">
                  <input value={l.name} onChange={(e) => update(i, { name: e.target.value })} />
                  <input inputMode="decimal" value={l.qty} onChange={(e) => update(i, { qty: Number(e.target.value) || 0 })} />
                  <input value={l.unit} onChange={(e) => update(i, { unit: e.target.value })} />
                </div>
                <div className="row between muted">
                  <span>{l.price !== undefined ? `Rs ${l.price}` : ""}</span>
                  <button className="btn danger small" onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))}>✕</button>
                </div>
              </div>
            ))}
            <button className="btn alt small" onClick={() => setShowRaw(!showRaw)}>{t("rawText")}</button>
            {showRaw && <pre className="raw">{raw}</pre>}
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn grow" disabled={!lines.length} onClick={save}>{t("addToStock")}</button>
              <button className="btn alt" onClick={() => setStep("pick")}>{t("back")}</button>
            </div>
          </>
        )}

        {step === "saved" && (
          <div style={{ marginTop: 24, textAlign: "center" }}>
            <div className="big">✅</div>
            <p>{t("addedToStock")}</p>
            <button className="btn" onClick={onClose}>{t("done")}</button>
          </div>
        )}
      </div>
    </div>
  );
}
