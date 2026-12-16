import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { zipSync } from "fflate";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [1360, 390]) {
    const p = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 880 },
      hasTouch: width === 390,
      reducedMotion: width === 390 ? "reduce" : "no-preference",
    });
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    const shot = async (name) => {
      await p.waitForTimeout(420);
      await p.screenshot({ path: "/tmp/glass-" + name + "-" + width + ".png" });
    };
    await p.goto("http://localhost:4173");
    await p.waitForSelector("#blueprint");
    await p.waitForTimeout(600);
    await shot("home");
    await p.click("#guide");
    await shot("guide");
    assert(await p.locator("#instructions").isVisible());
    await p.keyboard.press("Escape");
    await p.hover("#sample");
    await shot("nav");
    if (width > 900) {
      const start = p.locator("#start");
      assert.equal(
        await start.evaluate((el) => getComputedStyle(el).animationName),
        "nudge",
      );
      const box = await start.boundingBox();
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await p.mouse.move(5, 5);
      assert.equal(
        await start.evaluate((el) => getComputedStyle(el).animationName),
        "none",
      );
    }
    const art = await p.locator(".drawing").boundingBox();
    const lens = await p.locator(".lens").boundingBox();
    assert(lens.y >= art.y && lens.y + lens.height <= art.y + art.height);
    if (width > 900) {
      await p.mouse.move(art.x + 0.78 * art.width, art.y + 0.22 * art.height);
      await p.waitForTimeout(620);
      await shot("lens");
      assert((await p.locator(".lens").boundingBox()).x > lens.x + 60);
    }
    assert(
      await p
        .locator("#translator")
        .evaluate((el) => el.getBoundingClientRect().top >= innerHeight - 1),
    );
    await p.click("#start");
    await p.waitForFunction(
      () =>
        document.getElementById("choose").getBoundingClientRect().bottom <=
        innerHeight,
    );
    await p.waitForTimeout(450);
    await shot("work");
    await p.click("#sourceButton");
    await shot("languages");
    await p.keyboard.press("ArrowDown");
    await p.keyboard.press("Enter");
    assert.equal(await p.inputValue("#source"), "English");
    await p.click("#sourceButton");
    await p.keyboard.press("Home");
    await p.keyboard.press("Enter");
    assert.equal(await p.inputValue("#source"), "Auto");
    if (width > 900) {
      await p.hover("#urlMode");
      await p.waitForTimeout(450);
      assert(await p.locator("#drop").isVisible());
      assert.equal(
        await p
          .locator("#modes")
          .evaluate((el) => getComputedStyle(el, "::before").translate),
        "100%",
      );
      await p.click("#urlMode");
      assert(await p.locator("#remote").isVisible());
      await p.click("#filesMode");
    }
    if (await p.evaluate(() => scrollY > 90)) {
      await p.click("#toTop");
      await p.waitForFunction(() => scrollY === 0);
    }
    await p.click("#sample");
    await p.waitForSelector("#edits input");
    await shot("reader");
    if (width === 1360) {
      await p.setViewportSize({ width: 1060, height: 880 });
      assert(
        await p.evaluate(
          () =>
            document.querySelector("#dock").getBoundingClientRect().right <=
            document.querySelector("#guide").getBoundingClientRect().left,
        ),
      );
      await p.setViewportSize({ width, height: 880 });
    }
    const dockWidth = async () =>
      (await p.locator("#dock").boundingBox()).width;
    const before = await dockWidth();
    await p.click("#layout");
    await p.waitForSelector("#stream canvas:not([hidden])");
    assert.equal(await dockWidth(), before);
    await p.waitForTimeout(250);
    await p.evaluate(() => window.scrollTo(0, 360));
    const hidden = async () =>
      p.waitForFunction(() => document.querySelector("#dock.tucked") !== null);
    const shown = async () =>
      p.waitForFunction(() => !document.querySelector("#dock.tucked"));
    await hidden();
    await p.waitForTimeout(300);
    await shot("bubble");
    assert(await p.locator("#dockBubble").isVisible());
    if (width === 390) await p.tap("#dockBubble");
    else {
      const b = await p.locator("#dockBubble").boundingBox();
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    }
    assert(
      await p.locator("#dockLang").evaluate((el) => !el.matches(":focus")),
    );
    await p.mouse.move(5, 350);
    await p.waitForTimeout(300);
    await shown();
    await p.evaluate(() => scrollBy(0, 70));
    await hidden();
    await p.evaluate(() => scrollBy(0, -50));
    await shown();
    await shot("stream");
    if (width === 390) await p.click("#editMode");
    await p.fill("#edits textarea", "New text");
    await p.click("#editClose");
    const stable = await dockWidth();
    await p.click("#toggle");
    assert.equal(await dockWidth(), stable);
    assert.equal(await p.locator("#edits textarea").count(), 0);
    await p.click("#toggle");
    await p.click("#editMode");
    assert.equal(await p.inputValue("#edits textarea"), "New text");
    await p.click("#editClose");
    await p.click("#dockLang");
    await p.getByRole("menuitemradio", { name: "Thai" }).click();
    assert.equal(await p.inputValue("#target"), "Thai");
    assert.equal(await dockWidth(), stable);
    await p.click("#next");
    await p.waitForFunction(
      () => document.querySelector("#count").textContent === "2 / 2",
    );
    await p.click("#layout");
    await p.waitForSelector("#page");
    assert.match(await p.textContent("#info"), /Seaside/);
    await p.click("#expand");
    await p.waitForSelector("body.focusView");
    await shot("full");
    await p.keyboard.press("ArrowLeft");
    await p.waitForFunction(
      () => document.querySelector("#count").textContent === "1 / 2",
    );
    await p.click("#expand");
    await p.waitForSelector("body:not(.focusView)");
    await p.evaluate(() => scrollTo(0, 440));
    if (await p.locator("#dock.tucked").count())
      await p.mouse.click(width / 3, 340);
    await p.click("#toTop");
    await p.waitForFunction(() => scrollY === 0);
    await p.click("#clear");
    assert(await p.isVisible("#hero"));
    if (width > 900) {
      const jpg = await readFile("web/assets/encyclopedia-girls.jpg");
      const chapter = Object.fromEntries(
        Array.from({ length: 32 }, (_, i) => [i + 1 + ".jpg", jpg]),
      );
      await p.setInputFiles("#picker", {
        name: "chapter.zip",
        mimeType: "application/zip",
        buffer: Buffer.from(zipSync(chapter, { level: 0 })),
      });
      await p.click("#layout");
      await p.waitForSelector(".sheet canvas:not([hidden])");
      for (const n of [16, 32, 5]) {
        await p
          .locator(".sheet")
          .nth(n - 1)
          .evaluate((el) => el.scrollIntoView({ block: "start" }));
        await p.waitForFunction(
          (n) => document.getElementById("count").textContent === n + " / 32",
          n,
        );
        await p
          .locator(".sheet")
          .nth(n - 1)
          .locator("canvas")
          .waitFor({ state: "visible" });
        await p.waitForFunction(
          () =>
            document.querySelectorAll(".sheet canvas:not([hidden])").length <=
            6,
        );
      }
      if (await p.locator("#dock.tucked").count())
        await p.mouse.click(width / 3, 340);
      await p.click("#layout");
      assert.match(await p.textContent("#info"), /^5.jpg/);
      await p.click("#clear");
      assert.equal(await p.locator(".sheet").count(), 0);
    }
    assert.deepEqual(errors, []);
    console.log(width, "reader passed");
    await p.close();
  }
} finally {
  await browser.close();
}
