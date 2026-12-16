import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { route } from "../backend/router.js";
import { withDb } from "../backend/db.js";
import { memberIdentity } from "../backend/oidc.js";
const url = new URL(process.env.DATABASE_URL);
assert(
  ["127.0.0.1", "localhost"].includes(url.hostname),
  "Integration tests require local PostgreSQL",
);
const schema = "test_" + crypto.randomUUID().replaceAll("-", "");
const port = String(19000 + Math.floor(Math.random() * 10000)),
  origin = "http://localhost:" + port;
url.searchParams.set("options", "-c search_path=" + schema);
const env = {
  ...process.env,
  DATABASE_URL: url.href,
  PORT: port,
  WEB_ORIGIN: origin,
  API_ORIGIN: origin,
  GOOGLE_CLIENT_ID: "fixture",
  GOOGLE_CLIENT_SECRET: "fixture",
  OPENAI_API_KEY: "",
  FALLBACK_MODEL: "",
  GOOGLE_TRANSLATE_API_KEY: "",
};
const script = (file, ...args) =>
  execFileSync(process.execPath, ["scripts/" + file + ".js", ...args], {
    env,
    encoding: "utf8",
  });
let browser, server;
await withDb(process.env, (db) => db.query("CREATE SCHEMA " + schema));
try {
  script("migrate");
  script("migrate");
  const invite = script("invite-admin", "Test Admin").trim().split("\n").at(-1);
  server = spawn(process.execPath, ["backend/local.js"], {
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const addAuth = async () =>
    (
      await cdp.send("WebAuthn.addVirtualAuthenticator", {
        options: {
          protocol: "ctap2",
          transport: "internal",
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: true,
          automaticPresenceSimulation: true,
        },
      })
    ).authenticatorId;
  const memberAuth = await addAuth();
  const api = async (path, body, caller = origin) =>
    page.request.fetch(origin + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { Origin: caller },
      data: body,
    });
  const state = async () => (await (await api("auth/session")).json()).user;
  const signout = async () => {
    await page.click("#signout");
    await page.waitForFunction(() => document.getElementById("signout").hidden);
    assert.equal(await state(), null);
  };
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(origin);
  assert.equal((await api("admin")).status(), 403);
  assert.equal((await api("translate", {})).status(), 401);
  assert.equal(
    (
      await api(
        "auth/options",
        { action: "join", name: "bad" },
        "https://other.example",
      )
    ).status(),
    403,
  );
  assert.equal(
    (
      await api("auth/options", { action: "invite", invite: "x".repeat(43) })
    ).status(),
    400,
  );
  await page.click("#accountOpen");
  await page.click("#join >> xpath=../summary");
  await page.fill("#displayName", "Reader");
  let verification;
  page.on("request", (req) => {
    if (req.url().endsWith("/api/auth/verify"))
      verification = req.postDataJSON();
  });
  await page.click("#join button");
  await page.waitForSelector("#account", { state: "hidden" });
  assert.equal((await state()).role, "member");
  assert.equal((await api("auth/verify", verification)).status(), 400);
  assert.equal((await api("admin")).status(), 403);
  assert.equal((await api("translate", {})).status(), 503);
  await page.click("#accountOpen");
  await signout();
  await page.click("#accountOpen");
  await page.click("#login");
  await page.waitForSelector("#account", { state: "hidden" });
  assert.equal((await state()).role, "member");
  await page.goto(origin + "/admin.html");
  await page.click("#adminLogin");
  await page.waitForSelector("#authError:not(:empty)");
  assert.equal((await api("admin")).status(), 403);
  await signout();
  await cdp.send("WebAuthn.removeVirtualAuthenticator", {
    authenticatorId: memberAuth,
  });
  await addAuth();
  await page.goto(invite);
  await page.waitForURL(origin + "/admin.html");
  await page.click("#enroll");
  await page.waitForSelector("#adminLogin");
  assert.equal((await api("admin")).status(), 403);
  await page.click("#adminLogin");
  await page.waitForSelector("#stats:not([hidden])");
  assert.equal((await state()).role, "admin");
  assert.equal((await (await api("admin")).json()).members, 1);
  assert.equal(
    (
      await api("auth/options", {
        action: "invite",
        invite: invite.split("invite=")[1],
      })
    ).status(),
    400,
  );
  await signout();
  await page.click("#adminLogin");
  await page.waitForSelector("#stats:not([hidden])");
  assert.equal((await state()).role, "admin");
  const start = await page.request.get(origin + "/api/auth/google/start", {
    maxRedirects: 0,
  });
  const redirect = new URL(start.headers().location);
  assert.equal(redirect.hostname, "accounts.google.com");
  assert.equal(redirect.searchParams.get("code_challenge_method"), "S256");
  const rejected = await page.request.get(
    origin + "/api/auth/google/callback?code=no&state=invalid",
    { maxRedirects: 0 },
  );
  assert.equal(rejected.headers().location, origin + "/?signin=failed");
  await withDb(env, async (db) => {
    const identity = { subject: "123", name: "Test Admin" };
    const id = await memberIdentity(db, "google", identity);
    assert.equal(await memberIdentity(db, "google", identity), id);
    assert.notEqual(await memberIdentity(db, "apple", identity), id);
    assert.equal(
      (await db.query("SELECT role FROM ori_users WHERE id=$1", [id])).rows[0]
        .role,
      "member",
    );
    await db.query(
      "UPDATE ori_sessions SET expires_at=now()-interval '1 minute'",
    );
  });
  assert.equal((await api("admin")).status(), 403);
  const hosted = await route(
    new Request(origin + "/api/auth/local", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: "{}",
    }),
    env,
  );
  assert.equal(hosted.status, 404);
  assert.equal(
    (await api("auth/local", {}, "https://other.example")).status(),
    403,
  );
  await page.goto(origin);
  await page.click("#accountOpen");
  await page.click("#localLogin");
  await page.waitForSelector("#account", { state: "hidden" });
  assert.equal((await state()).role, "member");
  assert.equal((await api("admin")).status(), 403);
  await page.click("#accountOpen");
  await signout();
  console.log(
    "PostgreSQL integration passed: member and admin passkeys, isolation, replay, logout, expiry, OAuth state and identity separation.",
  );
} finally {
  await browser?.close();
  server?.kill();
  await withDb(process.env, (db) =>
    db.query("DROP SCHEMA " + schema + " CASCADE"),
  );
}
