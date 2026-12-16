import * as ort from "./assets/ocr/ort.wasm.min.mjs";
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("./assets/ocr/", import.meta.url).href;
let session;
// Extract connected components of the detector's shrunk text probability map.
function components(map, width, height) {
  const queue = new Int32Array(map.length),
    rects = [];
  for (let start = 0; start < map.length; start++) {
    if (map[start] < 0.3) continue;
    let count = 1,
      sum = map[start],
      left = width,
      right = 0,
      top = height,
      bottom = 0;
    map[start] = 0;
    queue[0] = start;
    for (let j = 0; j < count; j++) {
      const i = queue[j],
        x = i % width,
        y = Math.floor(i / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (const k of [i - width, i + width, i - 1, i + 1]) {
        if (map[k] >= 0.3 && Math.abs((k % width) - x) <= 1) {
          sum += map[k];
          map[k] = 0;
          queue[count++] = k;
        }
      }
    }
    const w = right - left + 1,
      h = bottom - top + 1;
    if (
      sum / count < 0.55 ||
      Math.min(w, h) < 3 ||
      Math.max(w, h) < 9 ||
      count < 30
    )
      continue;
    const pad = Math.round((0.85 * w * h) / (w + h));
    rects.push({
      l: Math.max(0, left - pad),
      r: Math.min(width, right + 1 + pad),
      t: Math.max(0, top - pad),
      b: Math.min(height, bottom + 1 + pad),
      v: h > w * 1.4,
    });
  }
  return rects;
}
// Join neighboring columns or rows of one utterance without merging across panel gutters.
function group(rects) {
  const groups = [];
  for (const a of rects) {
    const peers = groups.filter((b) => {
      const dx = Math.min(a.r, b.r) - Math.max(a.l, b.l),
        dy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      const w = Math.min(a.r - a.l, b.r - b.l),
        h = Math.min(a.b - a.t, b.b - b.t);
      const ratio = Math.max(a.r - a.l, b.r - b.l) / w;
      if (ratio > 2.5 && dy < 0.3 * h && dx > 0) return false;
      return (
        (dy > 0.22 * h && dx > -0.32 * Math.min(w, h)) ||
        (dx > 0.22 * w && dy > -0.28 * Math.min(w, h))
      );
    });
    for (const b of peers) {
      groups.splice(groups.indexOf(b), 1);
      a.l = Math.min(a.l, b.l);
      a.t = Math.min(a.t, b.t);
      a.r = Math.max(a.r, b.r);
      a.b = Math.max(a.b, b.b);
      a.v ||= b.v;
    }
    groups.push(a);
  }
  return groups;
}
self.onmessage = async ({ data: bitmap }) => {
  try {
    session ??= await ort.InferenceSession.create(
      new URL("./assets/ocr/det.onnx", import.meta.url).href,
      { executionProviders: ["wasm"] },
    );
    const scale = 1600 / Math.max(bitmap.width, bitmap.height);
    const dimension = (n) => 32 * Math.max(1, Math.round((n * scale) / 32));
    const w = dimension(bitmap.width),
      h = dimension(bitmap.height);
    const ctx = new OffscreenCanvas(w, h).getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h).data;
    const tensor = new Float32Array(w * h * 3);
    for (let channel = 0; channel < 3; channel++) {
      const mean = [0.485, 0.456, 0.406][channel],
        std = [0.229, 0.224, 0.225][channel];
      for (let i = 0; i < w * h; i++)
        tensor[channel * w * h + i] =
          (pixels[i * 4 + 2 - channel] / 255 - mean) / std;
    }
    const output = await session.run({
      [session.inputNames[0]]: new ort.Tensor("float32", tensor, [1, 3, h, w]),
    });
    const map = output[session.outputNames[0]];
    const boxes = group(group(components(map.data, w, h))).map(
      ({ l, t, r, b, v }) => ({
        box: [t / h, l / w, b / h, r / w].map((x) => Math.round(x * 1000)),
        vertical: v,
      }),
    );
    self.postMessage({ boxes });
  } catch (e) {
    self.postMessage({ error: e.message });
  } finally {
    bitmap.close();
  }
};
