import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { token, digest, one, tx } from "./db.js";
import { available, authorize, exchange, memberIdentity } from "./oidc.js";
export const fail = (status, message) => {
  throw Object.assign(new Error(message), { httpStatus: status });
};
const must = (value) => {
  if (!value)
    fail(400, "This request is invalid or expired. Please start again.");
  return value;
};
const json = (data, cookie) =>
  Response.json(data, { headers: cookie ? { "Set-Cookie": cookie } : {} });
const redirect = (location, cookie) =>
  new Response(null, {
    status: 303,
    headers: { location, ...(cookie ? { "Set-Cookie": cookie } : {}) },
  });
const lifetime = 8 * 3600;
function cookies(request, api) {
  const secure = api.startsWith("https:");
  const name = (key) => (secure ? "__Host-" : "") + "ori_" + key;
  return {
    read: (key) =>
      request.headers
        .get("cookie")
        ?.split(/;\s*/)
        .find((v) => v.startsWith(name(key) + "="))
        ?.slice(name(key).length + 1) || "",
    set: (key, value, age, sameSite = "Lax") =>
      name(key) +
      "=" +
      value +
      "; Path=/; HttpOnly; SameSite=" +
      sameSite +
      "; Max-Age=" +
      age +
      (secure ? "; Secure" : ""),
  };
}
export async function session(db, request, api) {
  const hash = digest(cookies(request, api).read("session"));
  return one(
    db,
    "SELECT u.id,u.role,u.display_name AS name,(SELECT count(*)::int FROM ori_passkeys WHERE user_id=u.id) AS passkeys FROM ori_sessions s JOIN ori_users u ON u.id=s.user_id WHERE s.digest=$1 AND s.expires_at>now()",
    [hash],
  );
}
export async function auth(db, request, env, origin, api, developmentMember) {
  const url = new URL(request.url),
    path = url.pathname,
    method = request.method;
  const rpID = new URL(origin).hostname,
    jar = cookies(request, api);
  const providers = available(env, api);
  const user = await session(db, request, api);
  const old = digest(jar.read("session"));
  async function issue(id) {
    const secret = token();
    await db.query(
      "DELETE FROM ori_sessions WHERE digest=$1 OR expires_at<=now()",
      [old],
    );
    await db.query(
      "INSERT INTO ori_sessions VALUES($1,$2,now()+$3*interval '1 second')",
      [digest(secret), id, lifetime],
    );
    return jar.set("session", secret, lifetime);
  }
  async function flowCookie(data, apple = false) {
    const key = token();
    await db.query("DELETE FROM ori_flows WHERE expires_at<=now()");
    await db.query("INSERT INTO ori_flows(digest,data) VALUES($1,$2)", [
      digest(key),
      data,
    ]);
    return jar.set("flow", key, 300, apple ? "None" : "Lax");
  }
  async function consume() {
    return must(
      (
        await one(
          db,
          "DELETE FROM ori_flows WHERE digest=$1 AND expires_at>now() RETURNING data",
          [digest(jar.read("flow"))],
        )
      )?.data,
    );
  }
  if (path === "/api/auth/session" && method === "GET")
    return json({
      user: user || null,
      providers,
      localLogin: !!developmentMember,
    });
  if (path === "/api/admin" && method === "GET") {
    if (user?.role !== "admin") fail(403, "Administrator passkey required.");
    return json(
      await one(
        db,
        "SELECT count(*) FILTER(WHERE role='member')::int AS members,count(*) FILTER(WHERE role='admin')::int AS admins,(SELECT count(*)::int FROM ori_invites WHERE expires_at>now()) AS invitations FROM ori_users",
      ),
    );
  }
  const oauth = path.match(/^\/api\/auth\/(google|apple)\/(start|callback)$/);
  if (oauth) {
    const [, provider, action] = oauth;
    if (!providers[provider]) fail(503, "This provider is not configured.");
    if (action === "start" && method === "GET") {
      const { url, flow } = authorize(env, api, provider);
      return redirect(url, await flowCookie(flow, provider === "apple"));
    }
    must(
      action === "callback" &&
        method === (provider === "apple" ? "POST" : "GET"),
    );
    const params =
      method === "GET"
        ? url.searchParams
        : new URLSearchParams(await request.text());
    try {
      const flow = await consume();
      must(
        flow.provider === provider &&
          flow.state === params.get("state") &&
          params.get("code"),
      );
      const identity = await exchange(env, flow, params.get("code"));
      const id = await memberIdentity(db, provider, identity);
      return redirect(origin + "/?signin=success", await issue(id));
    } catch {
      return redirect(origin + "/?signin=failed");
    }
  }
  if (method !== "POST") fail(404, "Unknown route.");
  must(
    request.headers.get("origin") === origin &&
      request.headers.get("content-type")?.startsWith("application/json"),
  );
  const body = must(await request.json().catch(() => null));
  if (path === "/api/auth/local" && developmentMember) {
    if (user) fail(409, "Sign out before switching accounts.");
    const cookie = await tx(db, async () => issue(await developmentMember(db)));
    return json({ ok: true }, cookie);
  }
  if (path === "/api/auth/logout") {
    await db.query("DELETE FROM ori_sessions WHERE digest=$1", [old]);
    return json({ ok: true }, jar.set("session", "", 0));
  }
  if (path === "/api/auth/options") {
    const { action } = body;
    must(["login", "admin-login", "join", "invite", "add"].includes(action));
    const login = action === "login" || action === "admin-login";
    const admin = action === "admin-login" || action === "invite";
    const flow = { action, role: admin ? "admin" : "member" };
    let options;
    if (login) {
      options = await generateAuthenticationOptions({
        rpID,
        userVerification: "required",
      });
    } else {
      flow.id = crypto.randomUUID();
      if (action === "add") {
        must(user?.role === "member");
        flow.id = user.id;
        flow.name = user.name;
        flow.session = old;
      } else if (admin) {
        must(typeof body.invite === "string" && body.invite.length === 43);
        flow.invite = digest(body.invite);
        const row = await one(
          db,
          "SELECT display_name FROM ori_invites WHERE digest=$1 AND expires_at>now()",
          [flow.invite],
        );
        if (!row)
          fail(400, "Administrator invitation expired or already used.");
        flow.name = row.display_name;
      } else {
        must(
          typeof body.name === "string" &&
            body.name.trim().length > 0 &&
            body.name.length <= 64,
        );
        flow.name = body.name.trim();
      }
      const excluded =
        action === "add"
          ? (
              await db.query("SELECT id FROM ori_passkeys WHERE user_id=$1", [
                user.id,
              ])
            ).rows
          : [];
      options = await generateRegistrationOptions({
        rpID,
        rpName: "Orikoma",
        userName:
          (admin ? "Admin · " : "") + flow.name + " · " + flow.id.slice(0, 8),
        userDisplayName: flow.name,
        userID: new TextEncoder().encode(flow.id),
        attestationType: "none",
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "required",
        },
        excludeCredentials: excluded,
      });
    }
    flow.challenge = options.challenge;
    return json(options, await flowCookie(flow));
  }
  if (path !== "/api/auth/verify") fail(404, "Unknown route.");
  const flow = await consume();
  must(flow.challenge && body.credential?.id);
  const common = {
    response: body.credential,
    expectedChallenge: flow.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  };
  const cookie = await tx(db, async () => {
    if (["login", "admin-login"].includes(flow.action)) {
      const key = await one(
        db,
        "SELECT k.* FROM ori_passkeys k JOIN ori_users u ON k.user_id=u.id WHERE k.id=$1 AND u.role=$2 FOR UPDATE OF k",
        [body.credential.id, flow.role],
      );
      if (!key) fail(403, "This passkey cannot sign in to this section.");
      const handle = body.credential.response?.userHandle;
      must(handle === Buffer.from(key.user_id).toString("base64url"));
      const result = await verifyAuthenticationResponse({
        ...common,
        credential: {
          id: key.id,
          publicKey: new Uint8Array(key.public_key),
          counter: Number(key.counter),
        },
      }).catch(() => null);
      must(result?.verified);
      await db.query("UPDATE ori_passkeys SET counter=$1 WHERE id=$2", [
        result.authenticationInfo.newCounter,
        key.id,
      ]);
      return issue(key.user_id);
    }
    must(["join", "invite", "add"].includes(flow.action));
    if (flow.action === "add")
      must(
        user?.role === "member" && user.id === flow.id && flow.session === old,
      );
    const result = await verifyRegistrationResponse(common).catch(() => null);
    must(result?.verified);
    const key = result.registrationInfo.credential;
    if (flow.action === "invite")
      must(
        await one(
          db,
          "DELETE FROM ori_invites WHERE digest=$1 AND expires_at>now() RETURNING digest",
          [flow.invite],
        ),
      );
    if (flow.action !== "add")
      await db.query(
        "INSERT INTO ori_users(id,role,display_name) VALUES($1,$2,$3)",
        [flow.id, flow.role, flow.name],
      );
    await db.query(
      "INSERT INTO ori_passkeys(id,user_id,public_key,counter) VALUES($1,$2,$3,$4)",
      [key.id, flow.id, Buffer.from(key.publicKey), key.counter],
    );
    // Enrollment alone never grants an administrative session.
    if (flow.action === "invite") return null;
    return issue(flow.id);
  });
  return json({ ok: true }, cookie);
}
