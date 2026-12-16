import test from "node:test";
import assert from "node:assert/strict";
import { localMember } from "../backend/local-member.js";
test("local login requires loopback app and database, disabled in production", () => {
  const req = new Request("http://localhost:4173/api/auth/local");
  const env = { DATABASE_URL: "postgres://localhost:55439/orikoma" };
  assert.equal(typeof localMember(req, env), "function");
  for (const change of [
    { NODE_ENV: "production" },
    { LOCAL_LOGIN: "false" },
    { DATABASE_URL: "postgres://outside.example/orikoma" },
    { WEB_ORIGIN: "https://public.example" },
    { API_ORIGIN: "https://public.example" },
  ])
    assert.equal(localMember(req, { ...env, ...change }), undefined);
  assert.equal(
    localMember(new Request("https://public.example/api/auth/local"), env),
    undefined,
  );
});
