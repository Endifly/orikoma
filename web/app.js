import { setupPopovers } from "./popovers.js";
import "./glass.js";
import { continuousReader } from "./stream.js";
import { exampleURL, isExample, mangaRegions } from "./manga.js";
import { overlay } from "./layout.js";
import { endpoint } from "./config.js";
import { unzipSync, zipSync } from "./assets/fflate.js";
const $ = (id) => document.getElementById(id);
const source = $("source"),
  target = $("target"),
  canvas = $("page");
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
let ocr,
  vertical = false,
  focusMode = false;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const mobile = matchMedia("(max-width: 900px)");
const stream = continuousReader($("stream"), {
  bitmap,
  draw,
  select(i) {
    if (!vertical || busy || i === index || !pages[i]) return;
    index = i;
    render(false);
  },
});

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
  demo = false;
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
    "dockLang",
    "sourceButton",
    "targetButton",
    "layout",
  ])
    $(id).disabled = busy;
  $("remote").querySelector("button").disabled = busy;
  $("dockSample").disabled = busy;
  syncLanguage();
  if (!pages.length) return;
  $("prev").disabled = busy || !index;
  $("next").disabled = busy || index === pages.length - 1;
  $("toggle").disabled =
    busy ||
    !(vertical
      ? pages.some((p) => p.regions?.length)
      : current().regions?.length);
  $("toggle").ariaPressed = String(original);
  $("toggle").querySelector("span").textContent = original
    ? "Translated"
    : "Raw";
  describe("toggle", original ? "Show translation" : "Show raw page");
  $("editMode").disabled =
    original || (!vertical && !focusMode && !current().regions?.length);
  $("editNumber").textContent = String(index + 1).padStart(2, "0");
  $("editHint").textContent = original
    ? "Switch to translated view to edit."
    : current().regions?.length
      ? ""
      : current().regions
        ? "No text detected."
        : "Use Review OCR to read this page.";
  $("editHint").hidden = !!current().regions?.length && !original;

  $("live").hidden = !demo || !current().manga;
  $("settings").hidden = demo;
  $("scan").hidden = demo || !!current().regions;
  $("save").disabled = busy || !pages.some(exportable);
  $("save").textContent =
    pages.length > 1 || pages[0].manga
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
  for (const field of $("edits").querySelectorAll("input,textarea"))
    field.disabled = busy;
  $("sourceButton").disabled = source.disabled = demo || busy;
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
    stream.track();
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
function draw(img, c, page) {
  resize(img, c, 3200);
  if (!original)
    page.regions?.forEach((r) =>
      overlay(c.getContext("2d"), r, target.value, page.demo),
    );
}
function paint() {
  if (vertical) stream.paintAll();
  else if (base) draw(base, canvas, current());
}
function textField() {
  const field = document.createElement(vertical ? "textarea" : "input");
  if (vertical) field.rows = 2;
  else field.type = "text";
  return field;
}
function render(redraw = true) {
  if (redraw) paint();
  controls();
  $("editor").scrollTop = 0;
  const p = current();
  $("credit").hidden = !(vertical ? pages[0].manga : p.manga);
  $("info").textContent =
    p.name +
    " · " +
    (demo
      ? "Built-in sample translation"
      : p.regions
        ? p.regions.length
          ? p.regions.filter(pending).length +
            " pending · Check OCR and translations in Page text. Clear unwanted source text to skip it."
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
        field = textField();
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
        const surface = vertical ? stream.canvas(index) : canvas;
        if (!surface) return;
        const ctx = surface.getContext("2d");
        ctx.strokeStyle = "#54745a";
        ctx.lineWidth = 3;
        ctx.strokeRect(
          (l * surface.width) / 1000,
          (t * surface.height) / 1000,
          ((r - l) * surface.width) / 1000,
          ((b - t) * surface.height) / 1000,
        );
      };
      field.onblur = paint;
    }
    const label = document.createElement("label"),
      translated = textField();
    label.textContent = demo ? region.original : target.value;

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
  if (vertical) {
    stream.jump(i);
    index = i;
    render(false);
    return;
  }
  const previous = index;

  const img = await bitmap(pages[i]);
  base?.close?.();
  base = img;
  index = i;
  render();
  if (!motion.matches)
    canvas.animate(
      [
        {
          opacity: 0.35,
          transform: "translateX(" + (i > previous ? 26 : -26) + "px)",
        },
        { opacity: 1, transform: "none" },
      ],
      { duration: 240, easing: "ease-out" },
    );
  if ($("dock").classList.contains("floating") || focusMode)
    canvas.scrollIntoView({ block: "start", behavior: "instant" });
}
function reader(open) {
  if (!open) {
    exitFocus();
    setVertical(false);
    stream.stop();
    setEditor(false);
  }
  revealDock();
  $("reader").hidden = !open;
  document.body.classList.toggle("reading", open);
  positionDock();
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
  positionDock();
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
  if (original && mobile.matches) setEditor(false);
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
examples.forEach(([text], i) => (target.options[i].dataset.example = text));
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
      syncLanguage();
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
  else if (vertical) stream.paintAll();
}
$("live").onclick = () =>
  task(async () => {
    const p = current();
    if (vertical) await changeLayout();
    pages = [p];
    index = 0;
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
  {
    const res = await fetch(endpoint, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body,
      signal: AbortSignal.timeout(100000),
    });
    if (res.status === 401) window.dispatchEvent(new Event("ori-sign-in"));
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
      else if (vertical) stream.paintAll();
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
    const zip = pages.length > 1 || pages[0].manga;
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

function describe(id, label) {
  $(id).title = label;
  $(id).setAttribute("aria-label", label);
}
const dock = $("dock");
let scrollAnchor = 0,
  keepVisibleUntil = 0;
const bubble = $("dockBubble");
function collapseDock() {
  dock.inert = true;
  dock.classList.add("tucked");
}
bubble.addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse") pinControls();
});
bubble.onclick = (e) => {
  pinControls();
  if (e.detail === 0)
    dock.querySelector("button:enabled:not(#dockSample)")?.focus();
};
function revealDock() {
  dock.inert = false;
  dock.classList.remove("tucked");
  scrollAnchor = Math.max(0, scrollY);
}
function followReading() {
  positionDock();
  const y = Math.max(
    0,
    Math.min(scrollY, document.documentElement.scrollHeight - innerHeight),
  );
  if (
    !pages.length ||
    !dock.classList.contains("floating") ||
    y < 12 ||
    performance.now() < keepVisibleUntil ||
    dock.matches(":has(:focus-visible)")
  ) {
    revealDock();
    return;
  }
  const delta = y - scrollAnchor;
  if (delta > 22) {
    collapseDock();
    scrollAnchor = y;
  } else if (delta < -7) {
    revealDock();
  } else if (dock.classList.contains("tucked") && delta > 0) scrollAnchor = y;
}
// A page turn can also scroll the document. Keep the controls available for the next turn.
function pinControls() {
  revealDock();
  keepVisibleUntil = performance.now() + 180;
}
for (const gesture of ["wheel", "touchmove"]) {
  addEventListener(
    gesture,
    () => {
      keepVisibleUntil = 0;
    },
    { passive: true },
  );
}
dock.addEventListener("click", pinControls, true);
dock.addEventListener("focusin", revealDock);
document.addEventListener("keydown", (e) => {
  if (e.key === "Tab") revealDock();
});
document.addEventListener("click", (e) => {
  if (
    !pages.length ||
    e.target.closest(
      "button,a,input,label,select,textarea,aside,dialog,summary,#dock",
    )
  )
    return;
  if (dock.classList.contains("tucked")) revealDock();
  else if (dock.classList.contains("floating")) collapseDock();
});
function positionDock() {
  const floating =
    focusMode ||
    document.querySelector("header").getBoundingClientRect().bottom <= 0;
  $("dockSlot").hidden = $("reader").hidden && !floating;
  dock.classList.toggle("floating", floating);
  if (!floating || !pages.length) revealDock();
}
function syncLanguage() {
  for (const select of [source, target]) {
    const button = $(select.id + "Button");
    const name = select.selectedOptions[0].text;
    button.textContent = name;
    button.ariaLabel = select.ariaLabel + ", " + name;
  }
  $("dockLang").ariaLabel = "Translation language, " + target.value;
  $("langName").textContent = target.value;
}
$("dockSample").onclick = () => $("sample").click();
source.addEventListener("change", syncLanguage);
target.addEventListener("change", syncLanguage);
syncLanguage();
addEventListener("scroll", followReading, { passive: true });
addEventListener("resize", positionDock);
$("toTop").onclick = () => {
  scrollTo({ top: 0, behavior: motion.matches ? "instant" : "smooth" });
};
setupPopovers(source, target, () => {
  if (!demo && pages.some(unfinished)) {
    exitFocus();
    scrollTo({ top: 0, behavior: "instant" });
  }
});
function setEditor(open) {
  const anchor =
    vertical && !mobile.matches && $("dock").classList.contains("floating")
      ? stream.canvas(index)?.parentElement
      : null;
  const bounds = anchor?.getBoundingClientRect();
  document.body.classList.toggle("editing", open);
  $("editMode").ariaExpanded = String(open);
  $("editor").hidden = (vertical || focusMode) && !open;
  if (bounds?.height) {
    const next = anchor.getBoundingClientRect(),
      line = innerHeight * 0.46;
    scrollBy(
      0,
      next.top - line + ((line - bounds.top) * next.height) / bounds.height,
    );
  }
}
$("editMode").onclick = () => {
  if (!vertical && !focusMode) {
    $("editor").scrollIntoView({
      block: "start",
      behavior: motion.matches ? "instant" : "smooth",
    });
    $("edits").querySelector("input")?.focus({ preventScroll: true });
    return;
  }
  setEditor(!document.body.classList.contains("editing"));
};
$("editClose").onclick = () => {
  setEditor(false);
  $("editMode").focus();
};
function setVertical(value) {
  vertical = value;
  document.body.classList.toggle("vertical", value);
  $("layout").ariaPressed = String(value);
  $("layout").querySelector("span").textContent = value ? "Paged" : "Vertical";
  describe(
    "layout",
    value ? "Switch to horizontal pages" : "Switch to vertical scrolling",
  );
  $("stream").hidden = !value;
  canvas.hidden = value;
  setEditor(value && !mobile.matches && !focusMode && !original);
}
async function changeLayout() {
  const wasFloating = focusMode || $("dock").classList.contains("floating");
  if (vertical) {
    const img = await bitmap(current());
    stream.stop();
    base?.close?.();
    base = img;
    setVertical(false);
    render();
    if (wasFloating)
      canvas.scrollIntoView({ block: "start", behavior: "instant" });
  } else {
    setVertical(true);
    stream.start(pages, index, base);
    render(false);
    if (index || wasFloating) stream.jump(index);
  }
  positionDock();
}
$("layout").onclick = () => task(changeLayout);
function focusView(value) {
  focusMode = value;
  document.body.classList.toggle("focusView", value);
  $("expand").ariaPressed = String(value);
  describe("expand", value ? "Exit fullscreen" : "Enter fullscreen");
  setEditor(!value && vertical && !mobile.matches && !original);
  controls();
  positionDock();
  if (vertical) stream.jump(index);
  else if (value) scrollTo(0, 0);
}
function exitFocus() {
  if (!focusMode) return;
  focusView(false);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
$("expand").onclick = () => {
  if (focusMode) return exitFocus();
  focusView(true);
  // In browsers without the Fullscreen API the same distraction-free layout still works.
  document.documentElement
    .requestFullscreen?.({ navigationUI: "hide" })
    .catch(() => {});
};
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && focusMode) focusView(false);
  else if (vertical) stream.jump(index);
});
document.addEventListener("keydown", (e) => {
  if (
    !pages.length ||
    document.querySelector("dialog[open],.popover:popover-open") ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  if (e.key === "Escape") {
    if (focusMode) exitFocus();
    else if (vertical) setEditor(false);
    return;
  }
  if (e.target.matches("input,select,textarea,[contenteditable]")) return;
  if (e.key.toLowerCase() === "f" && !e.repeat) $("expand").click();
  if (e.key === "ArrowRight") $("next").click();
  if (e.key === "ArrowLeft") $("prev").click();
});
let swipe;
canvas.addEventListener(
  "touchstart",
  (e) => {
    swipe = e.touches.length === 1 ? e.touches[0] : null;
  },
  { passive: true },
);
canvas.addEventListener(
  "touchend",
  (e) => {
    if (!swipe || vertical || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - swipe.clientX,
      dy = e.changedTouches[0].clientY - swipe.clientY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.6)
      $(dx < 0 ? "next" : "prev").click();
    swipe = null;
  },
  { passive: true },
);
