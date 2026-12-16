// The illustration remains a static SVG when motion or scripting is unavailable.
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const drawing = document.querySelector(".drawing");
async function artwork() {
  const response = await fetch("drawing.svg");
  if (!response.ok) return;
  const art = new DOMParser().parseFromString(
    await response.text(),
    "image/svg+xml",
  ).documentElement;
  if (art.localName !== "svg") return;
  const layers = [...art.querySelectorAll(":scope > g[transform]")].map(
    (node) => {
      const layer = document.createElementNS(art.namespaceURI, "g");
      node.replaceWith(layer);
      layer.append(node);
      return layer;
    },
  );
  // Use a second view into the same drawing, so the lens also magnifies moving sheets.
  const group = document.createElementNS(art.namespaceURI, "g");
  group.id = "sheets";
  for (const layer of layers) group.append(layer);
  art.append(group);
  art.setAttribute("id", "blueprint");
  const lens = document.createElementNS(art.namespaceURI, "svg");
  lens.setAttribute("viewBox", "0 0 112 112");
  lens.setAttribute("class", "loupe");
  lens.innerHTML =
    '<use href="#sheets" stroke="#303630" fill="#303630" stroke-linejoin="round"/>';
  const use = lens.firstChild;
  const sourceText = layers.at(-1).querySelector("text");
  sourceText.style.fill = "#303630";
  sourceText.style.opacity = "var(--source-text,1)";
  const translated = sourceText.cloneNode();
  translated.style.opacity = "var(--translated-text,0)";
  translated.setAttribute("font-size", "12");
  translated.setAttribute("font-family", "Sans, sans-serif");
  sourceText.after(translated);
  use.style.setProperty("--source-text", "0");
  use.style.setProperty("--translated-text", "1");
  const target = document.getElementById("target");
  function translateLens() {
    translated.textContent =
      target.selectedOptions[0]?.dataset.example || "Let's go!";
  }
  target.addEventListener("change", translateLens);
  translateLens();
  const rim = document.createElement("div");
  rim.className = "lens";
  rim.append(lens);
  drawing.replaceChildren(art, rim);
  let x = 181,
    y = 183,
    tx = x,
    ty = y,
    scroll = 0,
    ticket;
  function update() {
    ticket = 0;
    if (hero.hidden) return;
    const still = reduced.matches;
    const depth = still ? 0 : Math.min(1, window.scrollY / 340);
    if (still) {
      tx = 181;
      ty = 183;
      x = tx;
      y = ty;
    }
    x += (tx - x) * 0.15;
    y += (ty - y) * 0.15;
    scroll += (depth - scroll) * 0.12;
    if (still) scroll = 0;
    layers.forEach((layer, i) => {
      const d = [-0.25, 0.2, 0.65, 1.55][i];
      layer.setAttribute(
        "transform",
        "translate(" +
          (x - 181) * d * 0.048 +
          " " +
          ((y - 183) * d * 0.064 - scroll * d * 25) +
          ")",
      );
    });
    rim.style.left = x / 5.5 + "%";
    rim.style.top = y / 3.85 + "%";
    use.setAttribute(
      "transform",
      "translate(56 56) scale(1.53) translate(" + -x + " " + -y + ")",
    );
    if (Math.abs(x - tx) + Math.abs(y - ty) + Math.abs(depth - scroll) > 0.01)
      schedule();
  }
  function schedule() {
    if (!ticket) ticket = requestAnimationFrame(update);
  }
  function moveLens(e) {
    if (reduced.matches) return;
    const r = drawing.getBoundingClientRect();
    tx = Math.min(477, Math.max(80, ((e.clientX - r.left) * 550) / r.width));
    ty = Math.min(305, Math.max(80, ((e.clientY - r.top) * 385) / r.height));
    if (Math.hypot(tx - 439, ty - 79) < 55) {
      tx = 441;
      ty = 79;
    }
    schedule();
  }
  drawing.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") moveLens(e);
  });
  drawing.addEventListener("pointerdown", moveLens);
  drawing.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") {
      tx = 181;
      ty = 183;
      schedule();
    }
  });
  addEventListener("scroll", schedule, { passive: true });
  reduced.addEventListener("change", schedule);
  schedule();
}
artwork().catch(() => {});
// A small specular highlight follows the pointer on glass surfaces.
for (const el of document.querySelectorAll(".glass,#modes,#sample")) {
  el.addEventListener("pointermove", (e) => {
    if (reduced.matches || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    el.style.setProperty(
      "--glint",
      (100 * (e.clientX - r.left)) / r.width + "%",
    );
  });
}

// Translate the centre of the scene with the remaining visible hero area.
// Only transforms change during scroll. The workspace stays in normal document flow.
const hero = document.getElementById("hero");
const scene = hero.querySelector(".heroScene");
const start = document.getElementById("start");
const work = document.getElementById("translator");
let heroFrame;
function renderHero() {
  heroFrame = 0;
  if (hero.hidden) return;
  const height = hero.offsetHeight;
  const travel = Math.max(0, Math.min(scrollY, height));
  const remaining = height - travel;
  const progress = Math.min(1, travel / (height * 0.64));
  const scale = Math.min(
    1,
    Math.max(0.25, (remaining - 110) / Math.max(scene.offsetHeight, 1)),
    1 - 0.32 * progress,
  );
  scene.style.transform = reduced.matches
    ? "none"
    : `translateY(${travel * 0.5 + 32 * progress}px) scale(${scale})`;
  scene.style.opacity = reduced.matches
    ? "1"
    : String(Math.min(1, Math.max(0, (remaining - 155) / 100)));
  start.style.opacity = String(Math.max(0, 1 - progress * 5));
  start.inert = progress >= 0.2;
}
function scheduleHero() {
  if (!heroFrame) heroFrame = requestAnimationFrame(renderHero);
}
start.onclick = () => {
  const destination = Math.max(
    0,
    work.getBoundingClientRect().top +
      scrollY -
      Math.max(
        86,
        innerHeight -
          work.offsetHeight -
          document.querySelector("footer").offsetHeight,
      ),
  );
  scrollTo({
    top: destination,
    behavior: reduced.matches ? "instant" : "smooth",
  });
  document.getElementById("filesMode").focus({ preventScroll: true });
};
addEventListener("scroll", scheduleHero, { passive: true });
addEventListener("resize", scheduleHero);
new ResizeObserver(scheduleHero).observe(hero);
reduced.addEventListener("change", scheduleHero);
scheduleHero();

function settleStart() {
  start.classList.add("settled");
}
start.addEventListener("pointerenter", settleStart, { once: true });
start.addEventListener("focus", settleStart, { once: true });

// Slide one reflection between neighboring controls without changing selection.
for (const group of document.querySelectorAll("header nav,#dock,.actions")) {
  const clear = () => group.classList.remove("tracking");
  group.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const item = e.target.closest("button:enabled,#dockLang");
    if (!item || item.parentElement !== group) return;
    const pad = group.classList.contains("actions") ? 6 : 0;
    group.style.setProperty("--shine-x", item.offsetLeft - pad + "px");
    group.style.setProperty("--shine-y", item.offsetTop + "px");
    group.style.setProperty("--shine-w", item.offsetWidth + pad * 2 + "px");
    group.style.setProperty("--shine-h", item.offsetHeight + "px");
    group.classList.add("tracking");
  });
  group.addEventListener("pointerleave", clear);
  addEventListener("resize", clear);
  group.addEventListener("click", clear);
}
