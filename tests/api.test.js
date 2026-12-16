import test from "node:test";
import assert from "node:assert/strict";
import { translate } from "../backend/api.js";
import { handler } from "../backend/lambda.js";
const env = {
  OPENAI_API_KEY: "primary",
  ACCESS_CODE: "private",
  FALLBACK_BASE_URL: "https://host.example/v1",
  FALLBACK_MODEL: "self-hosted",
  FALLBACK_API_KEY: "secondary",
  GOOGLE_TRANSLATE_API_KEY: "google",
};
const input = {
  source: "Japanese",
  target: "English",
  tone: "Formal",
  context: [{ original: "昨日", translation: "Yesterday" }],
  glossary: [{ source: "京", target: "Kyo" }],
  lines: [
    { id: 4, text: "大阪" },
    { id: 8, text: "次" },
    { id: 9, text: "駅" },
  ],
};
const req = (data = input, code = "private") =>
  new Request("https://test/api/translate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + code,
    },
    body: JSON.stringify(data),
  });
const chat = (results, glossary = []) =>
  Response.json({
    choices: [{ message: { content: JSON.stringify({ results, glossary }) } }],
  });
const ok = (id, translation) => ({ id, status: "translated", translation });
test("reject missing keys, access errors, images, invalid and duplicate lines", async () => {
  assert.equal(
    (await translate(req(), { ACCESS_CODE: "private" })).status,
    503,
  );
  assert.equal((await translate(req(input, "wrong"), env)).status, 401);
  for (const data of [
    { image: "/9j/AAAA" },
    { ...input, lines: [input.lines[0], input.lines[0]] },
    { ...input, tone: "other" },
    { ...input, lines: [null] },
  ])
    assert.equal((await translate(req(data), env)).status, 400);
});
test("preserve successful IDs, pass context and terms, fall back only on unresolved IDs", async () => {
  const calls = [];
  const result = await (
    await translate(req(), env, async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, headers: init.headers, body });
      if (calls.length === 1)
        return chat(
          [
            ok(4, "Osaka"),
            { id: 8, status: "refused", translation: "" },
            ok(9, ""),
          ],
          [
            { source: "大阪", target: "Osaka" },
            { source: "京", target: "Wrong" },
          ],
        );
      if (calls.length === 2) return chat([ok(4, "wrong"), ok(8, "Next")]);
      return Response.json({
        data: { translations: [{ translatedText: "Station" }] },
      });
    })
  ).json();
  assert.equal(result.status, "translated");
  assert.deepEqual(
    result.results.map((r) => r.translation),
    ["Osaka", "Next", "Station"],
  );
  assert.deepEqual(
    result.results.map((r) => r.provider),
    ["openai", "open-source", "google"],
  );
  assert.equal(result.results[1].attempts[0].status, "refused");
  assert.deepEqual(
    result.glossary.map((g) => g.target),
    ["Kyo", "Osaka"],
  );
  assert.equal(calls[0].body.model, "gpt-5.6-luna");
  assert.equal(calls[0].body.response_format.json_schema.strict, true);
  assert.deepEqual(JSON.parse(calls[0].body.messages[1].content), input);
  assert.equal(calls[1].url, "https://host.example/v1/chat/completions");
  assert.equal(calls[1].headers.Authorization, "Bearer secondary");
  assert.deepEqual(
    JSON.parse(calls[1].body.messages[1].content).lines,
    input.lines.slice(1),
  );
  assert.deepEqual(calls[2].body.q, ["駅"]);
  assert.equal(calls[2].body.source, "ja");
  assert.equal(calls[2].headers.Authorization, undefined);
});
test("provider refusal, invalid JSON and outage return structured failures", async () => {
  let call = 0;
  const result = await (
    await translate(req(), env, async () => {
      call++;
      if (call === 1)
        return Response.json({
          choices: [{ message: { refusal: "declined" } }],
        });
      if (call === 2)
        return Response.json({
          choices: [{ message: { content: "garbage" } }],
        });
      return new Response(null, { status: 429 });
    })
  ).json();
  assert.equal(result.success, false);
  assert.equal(result.status, "failed");
  assert.deepEqual(
    result.results[0].attempts.map((a) => a.status),
    ["refused", "unavailable", "http_429"],
  );
  assert(result.results.every((r) => !r.success && !r.translation));
});
test("partial and duplicate model outputs never overwrite a valid row", async () => {
  const result = await (
    await translate(
      req(),
      { OPENAI_API_KEY: "x", ACCESS_CODE: "private" },
      async () => chat([ok(4, "A"), ok(8, "B"), ok(8, "C")]),
    )
  ).json();
  assert.equal(result.status, "partial");
  assert.deepEqual(
    result.results.map((r) => r.success),
    [true, false, false],
  );
});
test("Lambda preflight", async () => {
  const r = await handler({
    requestContext: { domainName: "test", http: { method: "OPTIONS" } },
    rawPath: "/api/translate",
  });
  assert.equal(r.statusCode, 204);
});
