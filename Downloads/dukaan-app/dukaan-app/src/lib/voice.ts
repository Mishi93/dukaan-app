import { Capacitor } from "@capacitor/core";
import { SpeechRecognition } from "@capacitor-community/speech-recognition";
import { TextToSpeech } from "@capacitor-community/text-to-speech";

const LANG = "ur-PK";

export type ListenResult = { ok: true; text: string } | { ok: false; reason: string };

/** Listen once and return the transcript. Uses Android's built-in recognizer (no API key). */
export async function listen(): Promise<ListenResult> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { available } = await SpeechRecognition.available();
      if (!available) return { ok: false, reason: "speech-unavailable" };
      let perm = await SpeechRecognition.checkPermissions();
      if (perm.speechRecognition !== "granted") perm = await SpeechRecognition.requestPermissions();
      if (perm.speechRecognition !== "granted") return { ok: false, reason: "permission" };
      const { matches } = await SpeechRecognition.start({
        language: LANG,
        maxResults: 1,
        popup: true, // Android's own listening dialog: big, obvious, works on low-end phones
        partialResults: false,
      });
      const text = matches?.[0]?.trim();
      return text ? { ok: true, text } : { ok: false, reason: "nothing-heard" };
    }

    // Browser fallback for development.
    const Ctor = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!Ctor) return { ok: false, reason: "speech-unavailable" };
    return await new Promise<ListenResult>((resolve) => {
      const r = new Ctor();
      r.lang = LANG;
      r.onresult = (e: any) => resolve({ ok: true, text: e.results[0][0].transcript });
      r.onerror = (e: any) => resolve({ ok: false, reason: e.error ?? "error" });
      r.onnomatch = () => resolve({ ok: false, reason: "nothing-heard" });
      r.start();
    });
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "error" };
  }
}

/** Speak text aloud with Android TTS (Urdu if the phone has the voice installed). */
export async function speak(text: string): Promise<{ ok: boolean; reason?: string }> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { supported } = await TextToSpeech.isLanguageSupported({ lang: LANG });
      if (!supported) return { ok: false, reason: "no-urdu-voice" };
      await TextToSpeech.speak({ text, lang: LANG, rate: 0.9, pitch: 1, volume: 1, category: "ambient" });
      return { ok: true };
    }
    if ("speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = LANG;
      window.speechSynthesis.speak(u);
      return { ok: true };
    }
    return { ok: false, reason: "tts-unavailable" };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "error" };
  }
}

export async function installUrduVoice() {
  try {
    await TextToSpeech.openInstall();
  } catch {
    /* not available on this device */
  }
}
