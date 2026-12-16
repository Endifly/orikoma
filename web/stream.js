// Keep each page's aspect ratio in the document after releasing its pixels.
export function continuousReader(container, { bitmap, draw, select }) {
  let entries = [],
    observer,
    frame = 0;
  function paint(entry) {
    if (!entry?.image) return;
    draw(entry.image, entry.canvas, entry.page);
    entry.slot.style.aspectRatio =
      entry.canvas.width + "/" + entry.canvas.height;
    entry.canvas.hidden = false;
  }
  function release(entry) {
    entry.near = false;
    entry.image?.close?.();
    entry.image = null;
    entry.canvas.hidden = true;
    entry.canvas.width = 1;
    entry.canvas.height = 1;
  }
  async function mount(entry) {
    entry.near = true;
    if (entry.image || entry.loading) return;
    entry.loading = true;
    try {
      const img = await bitmap(entry.page);
      if (!entry.near) {
        img.close?.();
        return;
      }
      entry.image = img;
      paint(entry);
      track();
    } catch (e) {
      entry.slot.querySelector("span").textContent = e.message;
    } finally {
      entry.loading = false;
    }
  }
  function stop() {
    observer?.disconnect();
    entries.forEach(release);
    entries = [];
    container.replaceChildren();
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function start(pages, active, base) {
    stop();
    observer = new IntersectionObserver(
      (changes) => {
        for (const change of changes) {
          const entry = entries[Number(change.target.dataset.index)];
          if (entry?.slot !== change.target) continue;
          if (change.isIntersecting) mount(entry);
          else release(entry);
        }
      },
      { rootMargin: "70% 0px" },
    );
    entries = pages.map((page, i) => {
      const slot = document.createElement("div"),
        canvas = document.createElement("canvas"),
        text = document.createElement("span");
      slot.dataset.index = i;
      slot.className = "sheet";
      slot.style.aspectRatio = page.demo
        ? "1104/1056"
        : base.width + "/" + base.height;
      canvas.hidden = true;
      canvas.setAttribute("aria-label", "Page " + (i + 1));
      text.textContent = "Page " + (i + 1);
      slot.append(text, canvas);
      container.append(slot);
      observer.observe(slot);
      return { slot, canvas, page };
    });
    // Show the initial sheet immediately while its independently owned bitmap loads.
    const first = entries[active];
    draw(base, first.canvas, first.page);
    first.canvas.hidden = false;
    track();
  }
  function track() {
    if (!entries.length || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!entries.length) return;
      const line = innerHeight * 0.46;
      const atEnd =
        scrollY > 0 &&
        innerHeight + scrollY >= document.documentElement.scrollHeight - 3;
      const i = entries.findIndex(
        (e) => e.slot.getBoundingClientRect().bottom > line,
      );
      select(i < 0 || atEnd ? entries.length - 1 : i);
    });
  }
  addEventListener("scroll", track, { passive: true });
  addEventListener("resize", track);
  return {
    start,
    stop,
    track,
    paintAll() {
      entries.forEach(paint);
    },
    canvas: (i) => entries[i]?.canvas,
    jump(i) {
      entries[i]?.slot.scrollIntoView({ block: "start", behavior: "instant" });
      track();
    },
  };
}
