const locale = { Japanese: "ja", Chinese: "zh", Thai: "th", Korean: "ko" };
function segments(text, lang, granularity) {
  return Array.from(
    new Intl.Segmenter(locale[lang] || "en", { granularity }).segment(text),
    (s) => s.segment,
  );
}
export function layout(g, text, lang, w, h) {
  const vertical = lang === "Japanese" && h >= w;
  const lead = lang === "Thai" ? 1.48 : 1.22;
  const units = [];
  for (const token of segments(text, lang, vertical ? "grapheme" : "word")) {
    if (
      !vertical &&
      units.length &&
      /^[.,!?:;…。，！？]+$/u.test(token) &&
      units.at(-1).trim()
    )
      units[units.length - 1] += token;
    else units.push(token);
  }
  let size = Math.min(h / lead, g.canvas.width * 0.048, w * 0.95);
  for (; ; size *= 0.93) {
    g.font = "600 " + size + "px Sans, sans-serif";
    if (vertical) {
      const rows = Math.max(1, Math.floor(h / (size * 1.08)));
      const cols = Math.ceil(units.length / rows);
      if (cols * size * lead > w) continue;
      return units.map((str, i) => ({
        str:
          {
            ー: "︱",
            "—": "︱",
            "…": "︙",
            "。": "︒",
            "、": "︑",
            "「": "﹁",
            "」": "﹂",
          }[str] || str,
        x: w / 2 + ((cols - 1) / 2 - Math.floor(i / rows)) * size * lead,
        y:
          h / 2 +
          ((i % rows) - (Math.min(units.length, rows) - 1) / 2) * size * 1.08,
      }));
    }
    const lines = [""];
    const fits = (str) => g.measureText(str).width <= w * 0.96;
    for (const unit of units) {
      if (!unit.trim()) {
        if (lines.at(-1)) lines[lines.length - 1] += " ";
        continue;
      }
      if (!fits(unit) && size > Math.min(10, g.canvas.width * 0.014)) {
        lines.length = 0;
        break;
      }
      for (const part of fits(unit)
        ? [unit]
        : segments(unit, lang, "grapheme")) {
        if (lines.at(-1) && !fits(lines.at(-1) + part)) lines.push(part);
        else lines[lines.length - 1] += part;
      }
    }
    if (lines.length && lines.length * size * lead <= h)
      return lines.map((str, i) => ({
        str: str.trim(),
        x: w / 2,
        y: h / 2 + (i - (lines.length - 1) / 2) * size * lead,
      }));
  }
}
export function overlay(
  g,
  { box: [t, l, b, r], translation, patches },
  lang,
  paper,
) {
  if (!translation.trim()) return;
  const sx = g.canvas.width / 1000,
    sy = g.canvas.height / 1000;
  const x = l * sx,
    y = t * sy,
    w = (r - l) * sx,
    h = (b - t) * sy;
  g.save();
  g.fillStyle = paper ? "#f7f6f0" : "#fff";
  for (const [left, top, width, height] of patches || [])
    g.fillRect(
      (left * sx) / 0.54,
      (top * sy) / 0.72,
      (width * sx) / 0.54,
      (height * sy) / 0.72,
    );
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillRect(x, y, w, h);
  g.fillStyle = "#202420";
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const line of layout(g, translation.trim(), lang, w, h))
    g.fillText(line.str, x + line.x, y + line.y, w);
  g.restore();
}
