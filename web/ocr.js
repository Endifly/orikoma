import Tesseract from "./assets/ocr/tesseract.esm.min.js";
const languages = {
  Auto: "jpn+eng",
  Japanese: "jpn",
  English: "eng",
  Thai: "tha",
  Korean: "kor",
  Chinese: "chi_sim",
  Spanish: "spa",
  French: "fra",
  German: "deu",
  Portuguese: "por",
  Indonesian: "ind",
  Vietnamese: "vie",
  Italian: "ita",
};
const root = new URL("./assets/ocr", import.meta.url).href;
let detector;
const workers = new Map();
export async function detect(img) {
  const copy = await createImageBitmap(img);
  detector ??= new Worker(new URL("./detect.js", import.meta.url), {
    type: "module",
  });
  return new Promise((resolve, reject) => {
    detector.onerror = () => {
      detector.terminate();
      detector = null;
      reject(Error("Detector unavailable. Check the OCR assets."));
    };
    detector.onmessage = ({ data }) =>
      data.error ? reject(Error(data.error)) : resolve(data.boxes);
    detector.postMessage(copy, [copy]);
  });
}
export async function recognize(img, { box: [t, l, b, r], vertical }, source) {
  const vert = vertical && ["Auto", "Japanese"].includes(source);
  const lang = vert ? "jpn_vert" : languages[source];
  if (!workers.has(lang)) {
    const worker = await Tesseract.createWorker(lang, 1, {
      corePath: root,
      workerPath: root + "/worker.min.js",
      langPath: root,
      cachePath: "ori-v1",
    });
    await worker.setParameters({ tessedit_pageseg_mode: vert ? "5" : "6" });
    workers.set(lang, worker);
  }
  const w = ((r - l) * img.width) / 1000,
    h = ((b - t) * img.height) / 1000;
  const scale = Math.min(4, 1800 / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * scale) + 24;
  c.height = Math.ceil(h * scale) + 24;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(
    img,
    (l * img.width) / 1000,
    (t * img.height) / 1000,
    w,
    h,
    12,
    12,
    w * scale,
    h * scale,
  );
  const { data } = await workers.get(lang).recognize(c);
  return {
    original: data.text.trim().replace(/\s+/g, vert ? "" : " "),
    confidence: data.confidence,
  };
}
export function release() {
  for (const worker of workers.values()) worker.terminate();
  workers.clear();
  detector?.terminate();
  detector = null;
}
export async function scanPage(img, source, progress) {
  const boxes = await detect(img);
  if (boxes.length > 100)
    throw Error(
      "Over 100 regions detected. Split this image into smaller pages.",
    );
  const manga =
    source === "Japanese" ||
    (source === "Auto" && boxes.some((r) => r.vertical));
  const sorted = [];
  while (boxes.length) {
    const top = Math.min(...boxes.map((r) => r.box[0]));
    const band = boxes
      .filter((r) => r.box[0] < top + 65)
      .sort((a, b) => (manga ? b.box[3] - a.box[3] : a.box[1] - b.box[1]));
    for (const r of band) {
      boxes.splice(boxes.indexOf(r), 1);
      sorted.push(r);
    }
  }
  for (const [i, r] of sorted.entries()) {
    progress(i + 1, sorted.length);
    Object.assign(r, await recognize(img, r, source), { translation: "" });
  }
  return sorted;
}
