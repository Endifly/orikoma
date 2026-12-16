import { auth, session, fail } from "./auth.js";
import { webOrigin, withDb } from "./db.js";
import { translate } from "./api.js";
export async function route(request, env, developmentMember) {
  const origin = webOrigin(env),
    api = env.API_ORIGIN || origin;
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  };
  const path = new URL(request.url).pathname;
  try {
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    const caller = request.headers.get("origin");
    if (caller && caller !== origin && path !== "/api/auth/apple/callback")
      fail(403, "Origin not allowed.");
    if (Number(request.headers.get("content-length")) > 150000)
      fail(413, "Request too large.");
    if (!env.DATABASE_URL && !env.HYPERDRIVE)
      fail(503, "Authentication is not configured.");
    let response;
    if (path === "/api/translate") {
      if (caller !== origin) fail(403, "Origin not allowed.");
      const user = await withDb(env, (db) => session(db, request, api));
      if (!user) fail(401, "Sign in to translate. Local OCR is free to use.");
      response = await translate(request, env);
    } else
      response = await withDb(env, (db) =>
        auth(db, request, env, origin, api, developmentMember),
      );
    for (const [key, value] of Object.entries(headers))
      response.headers.set(key, value);
    return response;
  } catch (e) {
    if (!e.httpStatus) console.error("API error", e.code || e.name);
    return Response.json(
      {
        error: e.httpStatus
          ? e.message
          : "Service unavailable. Try again shortly.",
      },
      { status: e.httpStatus || 503, headers },
    );
  }
}
