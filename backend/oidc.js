import { SignJWT, createRemoteJWKSet, importPKCS8, jwtVerify } from "jose";
import { digest, token, one, tx } from "./db.js";
const providers = {
  google: {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    keys: createRemoteJWKSet(
      new URL("https://www.googleapis.com/oauth2/v3/certs"),
    ),
  },
  apple: {
    authorize: "https://appleid.apple.com/auth/authorize",
    token: "https://appleid.apple.com/auth/token",
    issuer: "https://appleid.apple.com",
    keys: createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys")),
  },
};
export function available(env, api) {
  return {
    google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    apple: !!(
      api.startsWith("https://") &&
      env.APPLE_CLIENT_ID &&
      env.APPLE_KEY_ID &&
      env.APPLE_TEAM_ID &&
      env.APPLE_PRIVATE_KEY
    ),
  };
}
export function authorize(env, api, provider) {
  const state = token(),
    nonce = token(),
    verifier = token();
  const client = env[provider.toUpperCase() + "_CLIENT_ID"];
  const redirect = api + "/api/auth/" + provider + "/callback";
  const url = new URL(providers[provider].authorize);
  url.search = new URLSearchParams({
    client_id: client,
    redirect_uri: redirect,
    response_type: "code",
    scope: provider === "google" ? "openid email profile" : "email",
    state,
    nonce,
    ...(provider === "google"
      ? { code_challenge: digest(verifier), code_challenge_method: "S256" }
      : { response_mode: "form_post" }),
  });
  return {
    url: url.href,
    flow: { provider, state, nonce, verifier, redirect, client },
  };
}
async function appleSecret(env) {
  const key = await importPKCS8(
    env.APPLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    "ES256",
  );
  return new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: env.APPLE_KEY_ID })
    .setIssuer(env.APPLE_TEAM_ID)
    .setSubject(env.APPLE_CLIENT_ID)
    .setAudience("https://appleid.apple.com")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
}
export async function exchange(
  env,
  flow,
  code,
  fetcher = fetch,
  keys = providers[flow.provider].keys,
) {
  const { provider, nonce, verifier, redirect, client } = flow;
  const config = providers[provider];
  const body = new URLSearchParams({
    code,
    client_id: client,
    redirect_uri: redirect,
    grant_type: "authorization_code",
    client_secret:
      provider === "google" ? env.GOOGLE_CLIENT_SECRET : await appleSecret(env),
    ...(provider === "google" ? { code_verifier: verifier } : {}),
  });
  const r = await fetcher(config.token, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Error("Token exchange failed");
  const { payload } = await jwtVerify((await r.json()).id_token, keys, {
    issuer: config.issuer,
    audience: client,
    algorithms: ["RS256"],
    requiredClaims: ["sub", "exp", "iat", "nonce"],
    maxTokenAge: "10m",
  });
  if (
    payload.nonce !== nonce ||
    !payload.sub ||
    (payload.azp && payload.azp !== client)
  )
    throw Error("Invalid identity");
  return {
    subject: payload.sub,
    name: (payload.name || payload.email || "Member").slice(0, 100),
  };
}
export async function memberIdentity(db, provider, { subject, name }) {
  // Never merge users by email. An identity maps only to a member.
  return tx(db, async () => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      provider + ":" + subject,
    ]);
    const existing = await one(
      db,
      "SELECT user_id FROM ori_identities WHERE provider=$1 AND subject=$2",
      [provider, subject],
    );
    if (existing) {
      const user = await one(
        db,
        "SELECT id FROM ori_users WHERE id=$1 AND role='member'",
        [existing.user_id],
      );
      if (!user) throw Error("Invalid member");
      return user.id;
    }
    const id = crypto.randomUUID();
    await db.query(
      "INSERT INTO ori_users(id,role,display_name) VALUES($1,'member',$2)",
      [id, name],
    );
    await db.query("INSERT INTO ori_identities VALUES($1,$2,$3)", [
      provider,
      subject,
      id,
    ]);
    return id;
  });
}
