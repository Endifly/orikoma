import { test } from "node:test";
import assert from "node:assert/strict";
import { layout } from "../web/layout.js";
import { mangaRegions, isExample } from "../web/manga.js";
import { readFile } from "node:fs/promises";
const g = {
  canvas: { width: 1000 },
  measureText(s) {
    return { width: [...s].length * parseFloat(this.font.slice(4)) * 0.6 };
  },
};
test("Japanese flows down and starts new columns on the left", () => {
  const runs = layout(g, "今日は晴れ明日は雨", "Japanese", 60, 120);
  assert(runs[1].y > runs[0].y);
  assert(runs.at(-1).x < runs[0].x);
});
test("Thai and English use horizontal lines, even in tall bubbles", () => {
  for (const [lang, text] of [
    ["Thai", "ก็เสาที่เอาไว้ผูกเรือ"],
    ["English", "We all know things we can’t name, right?"],
  ]) {
    const runs = layout(g, text, lang, 85, 190);
    assert(runs.length > 1);
    assert(
      runs.every(
        (r, i) =>
          r.x === 42.5 &&
          (!i || r.y > runs[i - 1].y) &&
          !/^\p{M}|^[?!]$/u.test(r.str),
      ),
    );
    assert.equal(
      runs
        .map((r) => r.str)
        .join("")
        .replaceAll(" ", ""),
      text.replaceAll(" ", ""),
    );
  }
});
test("bundled manga matches remote fingerprint and has six regions", async () => {
  assert(
    await isExample(
      new Blob([await readFile("web/assets/encyclopedia-girls.jpg")]),
    ),
  );
  assert.equal(mangaRegions("Thai").length, 6);
});
