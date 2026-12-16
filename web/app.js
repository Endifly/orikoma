import { exampleURL, isExample, mangaRegions } from "./manga.js";
import { overlay } from "./layout.js";
import { endpoint } from "./config.js";
import { unzipSync, zipSync } from "./assets/fflate.js";
const $ = (id) => document.getElementById(id);
const source = $("source"),
  target = $("target"),
  canvas = $("page"),
  ctx = canvas.getContext("2d");
const languages = [
  "English",
  "Thai",
  "Japanese",
  "Korean",
  "Chinese",
  "Spanish",
  "French",
  "German",
  "Portuguese",
  "Indonesian",
  "Vietnamese",
  "Italian",
];
for (const lang of languages)
  for (const select of [source, target]) select.add(new Option(lang, lang));
const say = (message) => {
  $("status").textContent = message;
  $("entryStatus").textContent = message;
};
let ocr;
const pending = (r) => r.original.trim() && !r.success;
const unfinished = (p) => !p.regions || p.regions.some(pending);
const exportable = (p) => demo || p.regions?.some((r) => r.translation.trim());

function dialog(title, ...paragraphs) {
  $("modal").querySelector("h2").textContent = title;
  $("modal")
    .querySelector("div")
    .replaceChildren(
      ...paragraphs.map((text) =>
        Object.assign(document.createElement("p"), { textContent: text }),
      ),
    );
  $("modal").showModal();
}
$("close").onclick = () => $("modal").close();
$("guide").onclick = () =>
  dialog(
    "How it works",
    "1. Pick your languages. Add images, a ZIP of up to 100 pages, or a direct image link.",
    "2. Review OCR runs on this device. Correct the text below the page, select a tone and enter preferred names. Translate scans any remaining pages and sends the text for translation.",
    "3. Compare the original, edit the translated lines below each page and download the result. Closing the reader clears your work.",
  );
$("privacy").onclick = () =>
  dialog(
    "Privacy & processing",
    "Files and ZIPs open locally. Loading a link contacts the image host directly.",
    "OCR runs in your browser. Translate sends text, recent dialogue and names to the server. Configured providers may include OpenAI, a separate model host and Google Translate. Each provider has its own data terms.",
    "This app has no permanent image storage. Download your work before closing the reader. The sample uses built-in translations.",
  );
let pages = [],
  index = 0,
  base,
  busy = false,
  original = false,
  demo = false,
  code = "";
const current = () => pages[index];
function mode(url) {
  $("drop").hidden = url;
  $("remote").hidden = !url;
  $("urlMode").ariaPressed = String(url);
  $("filesMode").ariaPressed = String(!url);
  say("");
}
$("urlMode").onclick = () => mode(true);
$("filesMode").onclick = () => mode(false);
$("drop").onclick = (e) => {
  if (e.target !== $("picker") && !busy) $("picker").click();
};
$("picker").onchange = (e) => {
  load([...e.target.files]);
  e.target.value = "";
};
$("drop").ondragover = (e) => {
  e.preventDefault();
  $("drop").classList.add("over");
};
$("drop").ondragleave = () => $("drop").classList.remove("over");
$("drop").ondrop = (e) => {
  e.preventDefault();
  $("drop").ondragleave();
  load([...e.dataTransfer.files]);
};
function controls() {
  for (const id of [
    "sample",
    "example",
    "choose",
    "filesMode",
    "urlMode",
    "prev",
    "next",
    "clear",
    "save",
    "run",
    "live",
    "scan",
    "tone",
    "terms",
    "toggle",
    "source",
    "target",
  ])
    $(id).disabled = busy;
  $("remote").querySelector("button").disabled = busy;
  if (!pages.length) return;
  $("prev").disabled = busy || !index;
  $("next").disabled = busy || index === pages.length - 1;
  $("toggle").disabled = busy || !current().regions?.length;
  $("toggle").textContent = original ? "Translated" : "Original";
  $("live").hidden = !demo || !current().manga;
  $("settings").hidden = demo;
  $("scan").hidden = demo || !!current().regions;
  $("save").disabled = busy || !pages.some(exportable);
  $("save").textContent =
    pages.length > 1
      ? "Download ZIP (" + pages.filter(exportable).length + ")"
      : "Download";
  $("run").hidden = demo || !pages.some(unfinished);
  $("run").textContent = pages.some((p) =>
    p.regions?.some((r) => pending(r) && r.attempts),
  )
    ? "Retry failed"
    : pages.length > 1
      ? "Translate all"
      : "Translate";
  for (const field of $("edits").querySelectorAll("input"))
    field.disabled = busy;
  $("source").disabled = demo || busy;
  $("count").textContent = index + 1 + " / " + pages.length;
}
async function task(fn) {
  if (busy) return;
  busy = true;
  controls();
  say("");
  try {
    await fn();
  } catch (e) {
    say(e.message);
  } finally {
    busy = false;
    controls();
  }
}
const limit = 50_000_000;
async function collect(files) {
  if (files.reduce((s, f) => s + f.size, 0) > limit)
    throw Error("Choose up to 50 MB in total.");
  let bytes = 0,
    count = 0;
  function accept(name, size) {
    if (!/\.(png|jpe?g|webp)$/i.test(name) || /(^|\/)(__MACOSX|\.)/.test(name))
      return false;
    bytes += size;
    if (++count > 100 || bytes > 150_000_000)
      throw Error("Limit exceeded. Use up to 100 images and 150 MB unpacked.");
    return true;
  }
  const list = [];
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      const archive = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter: (f) => accept(f.name, f.originalSize),
      });
      for (const [name, data] of Object.entries(archive))
        list.push({ name, file: new Blob([data]) });
    } else if (accept(file.name, file.size))
      list.push({ name: file.name, file });
  }
  if (!list.length)
    throw Error(
      "No supported pages found. Choose JPG, PNG, WebP or a ZIP of images.",
    );
  return list.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
}
async function bitmap(p) {
  if (p.demo) {
    const img = new Image(1104, 1056);
    img.src = "sample.svg";
    await img.decode();
    return img;
  }
  const h = new Uint8Array(await p.file.slice(0, 12).arrayBuffer());
  if (!(
    (h[0] === 255 && h[1] === 216) ||
    (h[0] === 137 && h[1] === 80) ||
    String.fromCharCode(...h.slice(8)) === "WEBP"
  ))
    throw Error("Unsupported image data in " + p.name);
  try {
    return await createImageBitmap(p.file);
  } catch {
    throw Error("Cannot open " + p.name);
  }
}
function resize(img, c, max) {
  const scale = Math.min(
    demo && img.width === 540 ? 2 : 1,
    max / Math.max(img.width, img.height),
  );
  c.width = Math.max(1, Math.round(img.width * scale));
  c.height = Math.max(1, Math.round(img.height * scale));
  const g = c.getContext("2d");
  g.fillStyle = "white";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
}
function paint() {
  resize(base, canvas, 3200);
  if (!original)
    current().regions?.forEach((r) =>
      overlay(ctx, r, target.value, current().demo),
    );
}
function render() {
  paint();
  controls();
  const p = current();
  $("credit").hidden = !p.manga;
  $("info").textContent =
    p.name +
    " · " +
    (demo
      ? "Built-in sample translation"
      : p.regions
        ? p.regions.length
          ? p.regions.filter(pending).length +
            " pending · Check OCR and translations below. Clear unwanted source text to skip it."
          : "No text detected."
        : "Local OCR · " +
          (source.value === "Auto"
            ? "Auto checks Japanese and English. Select other sources manually. "
            : "") +
          "Translate sends only text to configured providers.");
  $("edits").replaceChildren();
  if (original) return;
  for (const [i, region] of (p.regions || []).entries()) {
    const row = document.createElement("div");
    if (!demo) {
      const label = document.createElement("label"),
        field = document.createElement("input");
      label.textContent =
        i +
        1 +
        " · OCR " +
        region.confidence +
        "%" +
        (region.attempts
          ? " · " +
            region.attempts.map((a) => a.provider + " " + a.status).join(" → ")
          : "");
      field.type = "text";
      field.value = region.original;
      field.maxLength = 1500;
      field.oninput = () => {
        region.original = field.value;
        region.success = false;
        region.translation = "";
        delete region.attempts;
        translated.value = "";
        paint();
        controls();
      };
      label.append(field);
      row.append(label);
      field.onfocus = () => {
        paint();
        const [t, l, b, r] = region.box;
        ctx.strokeStyle = "#54745a";
        ctx.lineWidth = 3;
        ctx.strokeRect(
          (l * canvas.width) / 1000,
          (t * canvas.height) / 1000,
          ((r - l) * canvas.width) / 1000,
          ((b - t) * canvas.height) / 1000,
        );
      };
      field.onblur = paint;
    }
    const label = document.createElement("label"),
      translated = document.createElement("input");
    label.textContent = demo ? region.original : target.value;
    translated.type = "text";
    translated.value = region.translation;
    translated.maxLength = 3000;
    translated.oninput = () => {
      region.translation = translated.value;
      region.success = !!translated.value.trim();
      paint();
      controls();
    };
    label.append(translated);
    row.append(label);
    $("edits").append(row);
  }
  controls();
}
async function show(i) {
  const img = await bitmap(pages[i]);
  base?.close?.();
  base = img;
  index = i;
  original = false;
  render();
}
function reader(open) {
  $("reader").hidden = !open;
  for (const id of ["hero", "entry", "modes", "sample"]) $(id).hidden = open;
  if (open) {
    lastSource = source.value;
    lastTarget = target.value;
  }
  if (!open) {
    base?.close?.();
    base = null;
    $("terms").value = "";
    ocr?.release();
    pages = [];
    demo = false;
    index = 0;
    $("edits").replaceChildren();
    canvas.width = 1;
    say("");
    controls();
  }
  window.scrollTo(0, 0);
}
function load(files) {
  return task(async () => {
    say("Opening pages…");
    const list = await collect(files);
    if (list.length === 1 && (await isExample(list[0].file)))
      return startDemo(list[0].file);
    const img = await bitmap(list[0]);
    pages = list;
    base = img;
    index = 0;
    original = false;
    reader(true);
    render();
    say("");
  });
}
$("remote").onsubmit = async (e) => {
  e.preventDefault();
  let file;
  await task(async () => {
    const url = new URL($("remote").querySelector("input").value);
    if (url.protocol !== "https:") throw Error("Please use an HTTPS link.");
    say("Loading image…");
    try {
      const res = await fetch(url, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(25000),
      });
      const ext = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
      }[res.headers.get("content-type")?.split(";")[0]];
      if (!res.ok || !ext) throw Error();
      const reader = res.body.getReader(),
        chunks = [];
      let size = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > limit) {
          await reader.cancel();
          throw Error();
        }
        chunks.push(value);
      }
      file = new File(chunks, "linked-page." + ext);
    } catch {
      throw Error(
        "Could not load this image. Check its size and sharing settings, or upload it directly.",
      );
    }
  });
  if (file) await load([file]);
};
$("prev").onclick = () => task(() => show(index - 1));
$("next").onclick = () => task(() => show(index + 1));
$("toggle").onclick = () => {
  original = !original;
  render();
};
const examples = [
  ["Let's go!", "Yeah!"],
  ["ไปกันเถอะ!", "อื้ม!"],
  ["行こう！", "うん！"],
  ["가자!", "응!"],
  ["走吧！", "好！"],
  ["¡Vamos!", "¡Sí!"],
  ["On y va !", "Oui !"],
  ["Los geht’s!", "Ja!"],
  ["Vamos!", "Sim!"],
  ["Ayo!", "Ya!"],
  ["Đi thôi!", "Ừ!"],
  ["Andiamo!", "Sì!"],
];
function sampleText() {
  pages[0].regions = mangaRegions(target.value);
  if (!pages[1]) return;
  const [a, b] = examples[target.selectedIndex];
  pages[1].regions = [
    { box: [200, 93, 279, 282], original: "行こう！", translation: a },
    { box: [770, 726, 845, 894], original: "うん！", translation: b },
  ];
}
let previous, lastSource, lastTarget;
$("example").onclick = () => {
  const input = $("remote").querySelector("input");
  input.value = exampleURL;
  input.focus();
  input.select();
};
$("sample").onclick = () =>
  task(async () => {
    const res = await fetch("assets/encyclopedia-girls.jpg");
    if (!res.ok) throw Error("Sample unavailable.");
    await startDemo(await res.blob(), true);
  });
async function startDemo(file, includeSketch = false) {
  const p = { name: "Encyclopedia Girls", file, manga: true };
  base = await bitmap(p);
  pages = [p];
  if (includeSketch) pages.push({ name: "Seaside Line", demo: true });
  index = 0;
  demo = true;
  original = false;
  previous = source.value;
  source.value = "Japanese";
  sampleText();
  reader(true);
  render();
  say("");
}
$("clear").onclick = () => {
  if (demo || current()?.manga) source.value = previous;
  reader(false);
};
source.onchange = target.onchange = () => {
  if (!pages.length) return;
  if (demo) sampleText();
  else {
    if (
      pages.some((p) => p.regions) &&
      !confirm(
        "Changing languages clears your translations and edits. Continue?",
      )
    ) {
      source.value = lastSource;
      target.value = lastTarget;
      return;
    }
    lastSource = source.value;
    lastTarget = target.value;
    $("terms").value = "";
    ocr?.release();
    pages.forEach((p) => delete p.regions);
  }
  original = false;
  render();
  say("");
};
async function scan(p, i) {
  if (p.regions) return;
  say("Loading local OCR models for page " + (i + 1) + "…");
  ocr ??= await import("./ocr.js");
  const img = await bitmap(p);
  try {
    p.regions = await ocr.scanPage(img, source.value, (n, total) =>
      say("Page " + (i + 1) + " · Reading region " + n + " of " + total + "…"),
    );
  } finally {
    img.close?.();
  }
  if (p === current()) render();
}
$("live").onclick = () =>
  task(async () => {
    const p = current();
    pages = [p];
    delete p.regions;
    demo = false;
    original = false;
    render();
    await scan(p, 0);
    say("Local OCR complete. Inspect the text below before translating.");
  });
$("scan").onclick = () =>
  task(async () => {
    await scan(current(), index);
    say("");
  });
function readTerms() {
  const terms = new Map();
  for (const line of $("terms").value.split("\n")) {
    if (!line.trim()) continue;
    const [from, to, ...rest] = line.split("=").map((s) => s.trim());
    if (rest.length || !from || !to || from.length > 80 || to.length > 80)
      throw Error(
        "Use one name = translation pair per line, up to 80 characters each.",
      );
    terms.set(from, to);
  }
  if (terms.size > 80) throw Error("Use up to 80 names.");
  return Array.from(terms, ([source, target]) => ({ source, target }));
}
async function translate(p, i) {
  const lines = p.regions
    .map((r, id) => (pending(r) ? { id, text: r.original.trim() } : null))
    .filter(Boolean);
  if (!lines.length) return;
  const context = pages
    .slice(0, i + 1)
    .flatMap((page) => page.regions || [])
    .filter((r) => r.success && r.original.trim() && r.translation.trim())
    .slice(-12)
    .map((r) => ({
      original: r.original.slice(0, 500),
      translation: r.translation.slice(0, 500),
    }));
  const body = JSON.stringify({
    lines,
    context,
    glossary: readTerms(),
    tone: $("tone").value,
    source: source.value,
    target: target.value,
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(code ? { Authorization: "Bearer " + code } : {}),
      },
      body,
      signal: AbortSignal.timeout(100000),
    });
    if (res.status === 401 && !attempt) {
      code = prompt("Enter the server access code") || "";
      if (code) continue;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(data.results))
      throw Error(data.error || "Check the translation server and try again.");
    for (const result of data.results) {
      const r = p.regions[result.id];
      if (r)
        Object.assign(r, {
          success: result.success,
          translation: result.translation,
          provider: result.provider,
          attempts: result.attempts,
        });
    }
    $("terms").value = data.glossary
      .map((t) => t.source + " = " + t.target)
      .join("\n");
    return;
  }
}
$("run").onclick = () =>
  task(async () => {
    if (source.value === target.value)
      throw Error("Select a different target language.");
    original = false;
    for (const [i, p] of pages.entries()) {
      if (!unfinished(p)) continue;
      await scan(p, i);
      say("Translating page " + (i + 1) + " of " + pages.length + "…");
      await translate(p, i);
      if (i === index) render();
    }
    const remaining = pages
      .flatMap((p) => p.regions || [])
      .filter(pending).length;
    say(
      remaining
        ? remaining + " unresolved lines. Review the OCR or retry."
        : "",
    );
    render();
  });
$("save").onclick = () =>
  task(async () => {
    const files = {};
    let total = 0;
    for (const [i, p] of pages.entries()) {
      if (!exportable(p)) continue;
      say("Preparing page " + (i + 1) + " of " + pages.length + "…");
      const img = await bitmap(p),
        c = document.createElement("canvas");
      resize(img, c, 3200);
      img.close?.();
      p.regions.forEach((r) =>
        overlay(c.getContext("2d"), r, target.value, p.demo),
      );
      const blob = await new Promise((resolve) =>
        c.toBlob(resolve, "image/png"),
      );
      if (!blob) throw Error("Unable to export this page.");
      total += blob.size;
      if (total > 180000000)
        throw Error("Export exceeds 180 MB. Use a smaller batch.");
      files[String(i + 1).padStart(3, "0") + ".png"] = new Uint8Array(
        await blob.arrayBuffer(),
      );
    }
    const zip = pages.length > 1;
    if (zip && pages[0].manga)
      files["credits.txt"] = new TextEncoder().encode(
        "001.png — Go Go! Encyclopedia Girls, page 1, by Kasuga. Translation and lettering adapted in Ori. Original and adaptation CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/ Source https://commons.wikimedia.org/wiki/File:Wikipe-tan_manga_page1.jpg",
      );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([zip ? zipSync(files, { level: 0 }) : files["001.png"]], {
        type: zip ? "application/zip" : "image/png",
      }),
    );
    a.download = "ori-" + target.value + (zip ? ".zip" : ".png");
    a.click();
    say("");
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  });
