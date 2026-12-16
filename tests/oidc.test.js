import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT, jwtVerify, exportPKCS8 } from "jose";
import { authorize, exchange, available } from "../backend/oidc.js";
const issuerKeys = await generateKeyPair("RS256");
const appleKeys = await generateKeyPair("ES256", { extractable: true });
const env = {
  APPLE_CLIENT_ID: "service.example",
  APPLE_TEAM_ID: "TEAM",
  APPLE_KEY_ID: "KEY",
  APPLE_PRIVATE_KEY: await exportPKCS8(appleKeys.privateKey),
  GOOGLE_CLIENT_ID: "google.example",
  GOOGLE_CLIENT_SECRET: "fixture",
};
const api = "https://app.example";
test("Apple is hidden on localhost without HTTPS", () => {
  assert.deepEqual(available(env, "http://localhost:4173"), {
    google: true,
    apple: false,
  });
  assert.deepEqual(available({}, api), { google: false, apple: false });
});
for (const provider of ["apple", "google"]) {
  test(
    provider +
      " verifies the signed ID token, issuer, audience, nonce and expiry",
    async () => {
      const { flow, url } = authorize(env, api, provider);
      const params = new URL(url).searchParams;
      const issuer =
        provider === "apple"
          ? "https://appleid.apple.com"
          : "https://accounts.google.com";
      assert.equal(
        params.get("redirect_uri"),
        api + "/api/auth/" + provider + "/callback",
      );
      assert.equal(params.get("nonce"), flow.nonce);
      if (provider === "apple")
        assert.equal(params.get("response_mode"), "form_post");
      async function run(overrides = {}, signer = issuerKeys.privateKey) {
        const id_token = await new SignJWT({
          nonce: flow.nonce,
          name: "Reader",
          sub: "reader-sub",
          iss: issuer,
          aud: flow.client,
          exp: Math.floor(Date.now() / 1000) + 300,
          ...overrides,
        })
          .setProtectedHeader({ alg: "RS256" })
          .setIssuedAt()
          .sign(signer);
        return exchange(
          env,
          flow,
          "test-code",
          async (_, init) => {
            const body = init.body;
            assert.equal(body.get("code"), "test-code");
            if (provider === "apple") {
              const { payload } = await jwtVerify(
                body.get("client_secret"),
                appleKeys.publicKey,
                { issuer: "TEAM", audience: issuer },
              );
              assert.equal(payload.sub, env.APPLE_CLIENT_ID);
            } else assert.equal(body.get("code_verifier"), flow.verifier);
            return Response.json({ id_token });
          },
          issuerKeys.publicKey,
        );
      }
      assert.deepEqual(await run(), { subject: "reader-sub", name: "Reader" });
      await assert.rejects(
        run({}, (await generateKeyPair("RS256")).privateKey),
        { code: "ERR_JWS_SIGNATURE_VERIFICATION_FAILED" },
      );
      for (const bad of [
        { nonce: "different" },
        { iss: "https://other.example" },
        { aud: "different" },
        { exp: 1 },
      ])
        await assert.rejects(run(bad));
    },
  );
}
