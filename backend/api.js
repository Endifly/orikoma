import { configured, pipeline } from "./providers.js";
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
export async function translate(request, env, fetcher = fetch) {
  const reply = (status, error) =>
    Response.json(typeof error === "string" ? { error } : error, { status });
  if (request.method !== "POST") return reply(405, "Use POST.");
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return reply(415, "Expected JSON.");
  if (!configured(env))
    return reply(
      503,
      "Configure a translation provider on the server. OCR works locally without a key.",
    );
  if (Number(request.headers.get("content-length")) > 150000)
    return reply(413, "Request too large.");
  const {
    source,
    target,
    lines,
    tone = "Natural",
    context = [],
    glossary = [],
  } = (await request.json().catch(() => null)) || {};
  const valid = (s, n) => typeof s === "string" && s.trim() && s.length <= n;
  if (
    !["Auto", ...languages].includes(source) ||
    !languages.includes(target) ||
    source === target ||
    !["Natural", "Casual", "Formal", "Literal"].includes(tone) ||
    !Array.isArray(lines) ||
    !lines.length ||
    lines.length > 100 ||
    lines.some((l) => !Number.isSafeInteger(l?.id) || !valid(l.text, 1500)) ||
    new Set(lines.map((l) => l.id)).size !== lines.length ||
    lines.reduce((n, l) => n + l.text.length, 0) > 12000 ||
    !Array.isArray(context) ||
    context.length > 12 ||
    context.some(
      (c) => !valid(c?.original, 500) || !valid(c.translation, 500),
    ) ||
    !Array.isArray(glossary) ||
    glossary.length > 80 ||
    glossary.some((g) => !valid(g?.source, 80) || !valid(g.target, 80))
  )
    return reply(400, "Invalid lines, languages, tone or context.");
  return reply(
    200,
    await pipeline(
      {
        source,
        target,
        tone,
        lines: lines.map(({ id, text }) => ({ id, text })),
        context: context.map(({ original, translation }) => ({
          original,
          translation,
        })),
        glossary: glossary.map(({ source, target }) => ({ source, target })),
      },
      env,
      fetcher,
    ),
  );
}
