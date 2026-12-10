// Copies Tesseract worker, wasm core and Urdu/English language data into public/ocr
// so receipt OCR works fully offline inside the APK (no CDN downloads).
import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const out = "public/ocr";
mkdirSync(out, { recursive: true });

cpSync("node_modules/tesseract.js/dist/worker.min.js", join(out, "worker.min.js"));

const coreDir = "node_modules/tesseract.js-core";
for (const f of readdirSync(coreDir)) {
  if (f.endsWith("-lstm.wasm.js")) cpSync(join(coreDir, f), join(out, f));
}

for (const lang of ["eng", "urd"]) {
  cpSync(
    `node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`,
    join(out, `${lang}.traineddata.gz`)
  );
}
console.log("OCR assets copied to", out);
