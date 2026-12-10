import { createWorker, type Worker } from "tesseract.js";

// All OCR assets ship inside the APK (public/ocr), so this works with no internet.
// Worker/core/lang paths must be absolute URLs because the worker runs from its own context.
const abs = (p: string) => new URL(p, document.baseURI).href.replace(/\/$/, "");

let workerPromise: Promise<Worker> | null = null;
let onProgress: ((p: number) => void) | undefined;

function getWorker(): Promise<Worker> {
  workerPromise ??= createWorker(["eng", "urd"], 1 /* LSTM only */, {
    workerPath: abs("ocr/worker.min.js"),
    corePath: abs("ocr"),
    langPath: abs("ocr"),
    workerBlobURL: false,
    gzip: true,
    logger: (m) => {
      if (m.status === "recognizing text") onProgress?.(m.progress);
    },
  });
  return workerPromise;
}

/** Shrink and grayscale the photo: faster OCR and usually better accuracy on phone photos. */
async function prepare(file: Blob, maxSide = 1800): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.filter = "grayscale(1) contrast(1.35)";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), "image/png"));
}

export async function recognizeReceipt(file: Blob, progress?: (p: number) => void): Promise<string> {
  onProgress = progress;
  const [worker, img] = await Promise.all([getWorker(), prepare(file)]);
  const { data } = await worker.recognize(img);
  return data.text;
}
