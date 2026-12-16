import { mkdirSync, copyFileSync, readdirSync } from "node:fs";
const root = "web/assets/ocr/";
mkdirSync(root, { recursive: true });
const copy = (from, name) => copyFileSync("node_modules/" + from, root + name);
for (const file of [
  "worker.min.js",
  "tesseract.esm.min.js",
  "worker.min.js.LICENSE.txt",
  "tesseract.min.js.LICENSE.txt",
])
  copy("tesseract.js/dist/" + file, file);
for (const file of readdirSync("node_modules/tesseract.js-core").filter((f) =>
  f.endsWith("-lstm.wasm.js"),
))
  copy("tesseract.js-core/" + file, file);
for (const lang of readdirSync("node_modules/@tesseract.js-data")) {
  const name = lang + ".traineddata.gz";
  copy("@tesseract.js-data/" + lang + "/4.0.0_best_int/" + name, name);
}
for (const lib of ["tesseract.js", "tesseract.js-core"])
  copy(
    lib + (lib === "tesseract.js" ? "/LICENSE.md" : "/LICENSE"),
    lib + "-LICENSE.txt",
  );
for (const file of [
  "ort.wasm.min.mjs",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
])
  copy("onnxruntime-web/dist/" + file, file);
copy("@gutenye/ocr-models/assets/ch_PP-OCRv4_det_infer.onnx", "det.onnx");
