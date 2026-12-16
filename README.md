# Orikoma (Ori)

A static manga reader and one stateless translation API. The browser opens files, extracts ZIPs, draws editable translations and exports PNGs. The browser detects and reads text locally. Only text, tone, recent dialogue and names leave the device for translation. PostgreSQL holds accounts, public passkey credentials, invitations, short-lived challenges and sessions. The application does not store manga or translations in PostgreSQL.

## Run locally

Use Node.js 22.15 or newer and Docker Compose. Run these commands at the project root.

```sh
npm ci
npm run db:setup
npm start
```

Open [Orikoma](http://localhost:4173). Use localhost consistently for passkeys. The setup script generates a local database password in the ignored .env, starts a PostgreSQL 17 container on loopback port 55439, and runs the idempotent schema migration. The Docker volume persists across restarts. Keep the generated credentials. To use existing Postgres instead, set DATABASE_URL and run `npm run db:migrate`. The installation stages OCR assets under web/assets/ocr/. Rebuild them with `npm run postinstall`.

### Local development

**Sign in → Bypass login** creates an ordinary session for a dedicated local developer member. It uses the local PostgreSQL database and cannot grant administrator access. Only the loopback server enables this shortcut, with a localhost frontend, API and database. Set LOCAL_LOGIN=false or NODE_ENV=production and restart to disable it. The Worker and Lambda adapters never enable it. Translation still uses configured providers and can incur charges.

### Passwordless access

- **Guests** can open the demo, preview uploads and run local OCR. Translation requests require a session.
- **Members** can register directly with a display name and passkey or sign in with Google or Apple. After SSO, open Account and add a passkey to that same account. Separate provider identities stay separate even if the email matches. Keep a backup key for passkey-only accounts. There is no password reset.
- **Administrators** enroll through an internal CLI. Run `npm run admin:invite -- "Your name"` in a trusted terminal connected to the intended database. Open the printed URL in a private window or signed-out browser. It expires after 15 minutes and creates a new administrator. Share the entire link only with its intended recipient. The token is in the URL fragment and is removed from the address bar immediately. Reloading before registration requires reopening the original link. After registering, sign in with the administrator passkey at [the admin page](http://localhost:4173/admin.html). Neither member passkeys nor social identities grant admin access.
- Session cookies are HttpOnly, SameSite=Lax and Secure in HTTPS deployments. Each session expires after eight hours. Sign out revokes it immediately. A five-minute, single-use challenge ties each operation to its browser. Production passkeys are bound to the frontend hostname, so choose that hostname before enrollment.

### SSO setup

Add the variables from .env.example to .env or your secret store and restart the backend. Disabled providers are not configured. Register these exact callback URLs, replacing the origin with your public API origin when deployed.

| Provider | Callback | Variables |
|---|---|---|
| Google web client | `http://localhost:4173/api/auth/google/callback` | GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET |
| Apple Services ID | `https://your-domain.example/api/auth/apple/callback` | APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY |

Use a verified HTTPS domain for Apple. Store the PKCS#8 signing key server-side with escaped newlines. Apple uses a form POST callback. Google uses PKCE. The backend validates the signed ID token, audience, issuer, expiry and nonce. See [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) and [Sign in with Apple](https://developer.apple.com/documentation/signinwithapplerestapi/request-an-authorization-to-the-sign-in-with-apple-server).

### Translation workflow

1. **Try a sample → Test local OCR** switches from prepared examples to actual local detection on the original Japanese JPEG. No credentials are needed. With your own images choose **Review OCR** to inspect one page before paying for translation. Focus a source field to see its detected box. Correct misreads or empty the source to skip it.
2. In the existing `.env`, set `OPENAI_API_KEY` or an alternative provider, and restart the server. Keep all keys outside web/. Set the source language explicitly for languages other than Japanese and English.
3. Choose a tone and optionally enter names as one source = translation pair per line. **Translate all** scans untouched pages and processes them sequentially in numeric filename order. Click **Retry failed** to resubmit unresolved text. Successfully translated lines remain editable. Closing or refreshing clears all dialogue and names.

## Reading modes

Scroll down from the full-screen illustration or choose **Start translating** to reach the upload and URL tools. Move the lens over the speech bubble on the home drawing to preview a translation in the selected language. The illustration and controls use SVG, CSS and browser APIs. Reduced motion disables pointer tracking and parallax.

Open **Try a sample**. As the header scrolls away, the controls float over the reader. Scroll down to collapse them into a small bubble. Hover over the bubble, tap it or scroll up to expand it. Tapping the page also toggles the controls. Tab also reveals the controls. **Raw** shows the original lettering. **Vertical** places all pages in a continuous scroll, decodes nearby pages on demand and moves Page text to a side panel. On a phone, tap the edit icon to open it. **Paged** returns to the active page. Swipe or use the left and right arrow keys to turn pages. **F** enters or exits fullscreen, with an in-page focus view if native fullscreen is unavailable. **Escape** exits fullscreen or closes the vertical editor.

Run `npm run test:reader` against the local server on port 4173 to exercise these controls at desktop and mobile widths and verify page tracking in a 32-page ZIP.

## OCR and translation

- PaddleOCR PP-OCRv4 mobile detection runs in a Web Worker through ONNX Runtime Web. The browser groups neighboring detection boxes and runs Tesseract.js LSTM recognition on the crops. Japanese uses jpn_vert for vertical regions and jpn for horizontal text. Auto uses Japanese and English data. The first scan downloads the detector, WebAssembly runtimes and selected language files from the same static site. Allow roughly 25–30 MB for an initial Japanese/English scan before browser caching. Large pages, stylized titles, artwork, unusual reading order and furigana can cause misses and false positives. Sound effects can also be detected. No classifier distinguishes them from dialogue.
- The primary is [GPT-5.6 Luna](https://developers.openai.com/api/docs/models/gpt-5.6-luna) with strict [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat). Override OPENAI_MODEL with another Chat Completions model supporting JSON schema. Each page includes up to 12 prior translated lines and 80 glossary entries. Accepted new name pairs must occur in the source and translated text. Existing spellings take precedence. Check the glossary for ambiguous names. It is session-local.
- To connect your model, set FALLBACK_BASE_URL to the server's OpenAI-compatible base URL including /v1, plus FALLBACK_MODEL and optionally FALLBACK_API_KEY. Use HTTPS outside local development. The server must be reachable by the backend. Enable FALLBACK_JSON_ONLY for servers that implement json_object but lack strict schemas. Both LLMs receive the tone, glossary and context.
- Set GOOGLE_TRANSLATE_API_KEY to enable [Google Cloud Translation Basic v2](https://docs.cloud.google.com/translate/docs/reference/rest/v2/translate) as the last provider. It receives only remaining texts and languages and cannot follow the same tone or glossary instructions.
- Missing providers are skipped. A refusal, timeout, HTTP failure, invalid output or missing ID advances only unresolved lines. Each configured provider can receive sensitive text and incur charges. Only enable providers whose terms and data handling suit your content. If all fail the reader keeps the original text visible.

### API

POST JSON to /api/translate with source, target, tone, lines (unique integer id and text), optional context (original and translation) and optional glossary (source and target). Maximum 100 lines, 1,500 characters per line and 12,000 total. Requests require the session cookie and configured frontend Origin. Successful transport can still return a partial or failed translation. Check the status and each result's success flag.

```json
{
  "success": true,
  "status": "translated",
  "results": [{
    "id": 0, "success": true, "provider": "open-source", "translation": "Let's go!",
    "attempts": [{"provider": "openai", "status": "refused"}, {"provider": "open-source", "status": "translated"}]
  }],
  "glossary": []
}
```

## Deployment

Run `npm ci` before publishing the static directory. Serve .mjs as text/javascript, .wasm as application/wasm and .traineddata.gz as raw gzip files without a Content-Encoding header.

Configure WEB_ORIGIN as the exact HTTPS frontend origin without a trailing slash, the translation credentials and provider settings. Prefer one origin for the frontend and API. For a separate API, use a same-site subdomain, set API_ORIGIN on the backend and set the absolute translation URL in web/config.js. Keep all /api/* paths on that API origin. Do not cache API responses. Run migrations from a trusted environment with DATABASE_URL. Add request throttling and translation budgets before opening public registration to traffic.

- **Cloudflare Workers** — Use the supplied nodejs_compat configuration. Bind Hyperdrive as HYPERDRIVE or supply a pooled PostgreSQL DATABASE_URL. Add secrets using Wrangler, then deploy the Worker and generated static assets.
- **S3** — Publish the contents of web/ behind CloudFront. Route /api/* to the backend, forwarding cookies, query strings and Origin, with caching disabled.
- **AWS Lambda** — Package backend/, package.json and production dependencies including pg, jose and @simplewebauthn/server. Use Node.js 22, handler backend/lambda.handler, payload v2, a pooled TLS PostgreSQL URL, and a 120-second timeout. The handler manages CORS and cookies. Use a separate migration step. These cloud configurations have not been deployed by the local test suite.

## Scope and limits

- JPEG, PNG and WebP, including ZIP archives. Up to 50 MB combined input, 100 pages, 150 MB unpacked, 180 MB of exported PNG data. Large batches can exhaust browser memory, especially on mobile.
- Direct HTTPS image URLs must allow browser CORS. HTML chapter links, authenticated readers and in-place overlays on third-party sites are outside this version.
- Output is capped at 3200 pixels. White rectangles cover detected text. They can obscure textured backgrounds. Region coordinates and translation quality depend on the model. There is no inpainting or manual box adjustment.
- Source pages stay in browser memory. Download ZIP includes pages with translated text.

## Development

Run `npm test` for API, signed OIDC token and layout tests. Run `npm run test:auth` with Docker PostgreSQL running and Chrome installed for virtual passkey tests using an isolated temporary schema and a temporary local server. With the server running and Chrome installed, run `npm run browser` for real browser OCR tests with simulated translation. The tests use a local sample and intercept translation and remote image requests. They never require provider credentials.

Run `node scripts/art.js` to regenerate both original SVG pages. The static directory includes local DM Sans and IBM Plex Mono fonts and the browser build of fflate with their licenses. No frontend build is required.

## Real manga demo

**Try a sample** opens [Go Go! Encyclopedia Girls, page 1](https://commons.wikimedia.org/wiki/File:Wikipe-tan_manga_page1.jpg) by Kasuga, followed by the original Seaside Line drawing. The unmodified JPEG and the translated adaptations of that page are licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Keep the attribution, source, license and change notice with shared adaptations. Exports of the demo package the PNG and credits.txt together even for a single page. The logo, folder, hero drawing and Seaside Line sample are original project SVGs. The bundled DM Sans and IBM Plex Mono fonts include SIL Open Font License notices in web/assets/.

**From URL → Use a real manga URL → Load image** fetches the [direct JPEG](https://upload.wikimedia.org/wikipedia/commons/5/58/Wikipe-tan_manga_page1.jpg) from Wikimedia. A matching SHA-256 fingerprint on a single image enables the built-in translations without an API call. Use Test local OCR to scan the same page. Run `LIVE_URL=1 npm run browser` to include the actual remote fetch.

The renderer sets Japanese in vertical right-to-left columns in tall regions and uses horizontal lines for Thai and English. It segments words and grapheme clusters with Intl.Segmenter. Standalone captions use the same white masks as bubble text. The masks are white and cannot reconstruct artwork.
