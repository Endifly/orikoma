import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { zipSync, unzipSync } from "fflate";
import { readFile } from "node:fs/promises";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 940 } });
  p.setDefaultTimeout(30000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:" + (process.env.PORT || 4173));
  await p.waitForSelector("#target option", { state: "attached" });
  await p.screenshot({ path: "/tmp/ori.png" });
  await p.click("#sample");
  await p.waitForSelector("#edits input");
  await p.screenshot({ path: "/tmp/ori-demo.png", fullPage: true });
  await p.click("#targetButton");
  await p.getByRole("menuitemradio", { name: "Thai" }).click();
  assert.match(await p.inputValue("#edits input"), /มีของ/);
  await p.locator("#page").screenshot({ path: "/tmp/ori-th.png" });
  await p.click("#targetButton");
  await p.getByRole("menuitemradio", { name: "Japanese" }).click();
  await p.locator("#page").screenshot({ path: "/tmp/ori-ja.png" });
  await p.click("#targetButton");
  await p.getByRole("menuitemradio", { name: "English" }).click();
  await p.locator("#page").screenshot({ path: "/tmp/ori-en.png" });
  await p.click("#targetButton");
  await p.getByRole("menuitemradio", { name: "Thai" }).click();
  await p.fill("#edits input", "test");
  // Editing can scroll the controls offscreen. Keyboard navigation brings them back.
  await p.keyboard.press("Shift+Tab");
  await p.click("#toggle");
  assert.equal(await p.locator("#edits input").count(), 0);
  await p.click("#toggle");
  assert.equal(await p.inputValue("#edits input"), "test");
  async function download() {
    const event = p.waitForEvent("download");
    await p.click("#save");
    return readFile(await (await event).path());
  }
  const sampleFiles = unzipSync(await download());
  assert.match(
    new TextDecoder().decode(sampleFiles["credits.txt"]),
    /Kasuga.*CC BY-SA 3.0/,
  );
  const png = sampleFiles["002.png"];
  await p.click("#live");
  await p.waitForSelector("#edits input");
  const detected = await p
    .locator("#edits input")
    .evaluateAll((els) => els.map((e) => e.value));
  assert(
    detected.some((t) => t.includes("港に係留")),
    JSON.stringify(detected),
  );
  await p.click("#clear");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: "/tmp/ori-phone.png", fullPage: true });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  const jpg = await readFile("web/assets/encyclopedia-girls.jpg");
  await p.setInputFiles("#picker", "web/assets/encyclopedia-girls.jpg");
  await p.waitForSelector("#credit");
  const single = unzipSync(await download());
  assert(single["001.png"]);
  assert.match(
    new TextDecoder().decode(single["credits.txt"]),
    /Kasuga.*CC BY-SA 3.0/,
  );
  await p.click("#clear");
  await p.setInputFiles("#picker", {
    name: "pages.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zipSync({ "10.png": jpg, "2.png": jpg })),
  });
  await p.waitForSelector("#page");
  assert.match(await p.textContent("#info"), /^2.png/);
  await p.click("#next");
  await p.waitForFunction(() =>
    document.getElementById("info").textContent.startsWith("10.png"),
  );
  assert.match(await p.textContent("#info"), /^10.png/);
  let calls = 0;
  await p.route("**/api/translate", (route) => {
    const body = route.request().postDataJSON();
    assert.equal(body.target, "Thai");
    assert(!("image" in body));
    assert(body.lines.some((line) => line.text.includes("係留")));
    assert.equal(body.tone, "Casual");
    if (calls) {
      assert(body.context.length);
      assert.equal(body.glossary[0].target, "Tokyo");
    }
    calls++;
    return route.fulfill({
      json: {
        results: body.lines.map(({ id }) => ({
          id,
          success: true,
          provider: "openai",
          attempts: [],
          translation: "ทดสอบ",
        })),
        glossary: [{ source: "東京", target: "Tokyo" }],
      },
    });
  });
  await p.selectOption("#tone", "Casual");
  await p.click("#run");
  await p.waitForSelector("#edits input", { timeout: 90000 });
  await p.waitForSelector("#run", { state: "hidden" });
  assert.equal(Object.keys(unzipSync(await download())).length, 2);
  assert.equal(calls, 2);
  await p.click("#clear");
  await p.click("#urlMode");
  if (process.env.LIVE_URL) {
    await p.click("#example");
    await p.click("#remote .primary");
    await p.waitForSelector("#credit", { timeout: 30000 });
    assert.match(await p.inputValue("#edits input"), /มีของ/);
    await p.click("#clear");
  }
  await p.route("https://example.org/image", (route) =>
    route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      contentType: "image/png",
      body: Buffer.from(png),
    }),
  );
  await p.fill("#remote input", "https://example.org/image");
  await p.click("#remote .primary");
  await p.waitForSelector("#page");
  assert.deepEqual(errors, []);
  console.log(
    "Sample, edit, compare, export, mobile, ZIP ordering, mocked API and URL passed",
  );
} finally {
  await b.close();
}
