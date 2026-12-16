# Ori

A static manga reader and one stateless translation API. The browser opens files, extracts ZIPs, draws editable translations and exports PNGs. The browser detects and reads text locally. Only text, tone, recent dialogue and names leave the device for translation. There is no database, account, upload bucket or job queue.

## Run locally

With Node.js 22.15 or newer, run `npm ci` and `npm start`, then open [the local reader](http://127.0.0.1:4173). The install step stages the OCR runtime and models under web/assets/ocr/. To refresh the generated files manually run `npm run postinstall`.

1. **Try a sample → Test local OCR** switches from prepared examples to actual local detection on the original Japanese JPEG. No credentials are needed. With your own images choose **Review OCR** to inspect one page before paying for translation. Focus a source field to see its detected box. Correct misreads or empty the source to skip it.
2. Copy `.env.example` to `.env`, set `OPENAI_API_KEY` or an alternative provider, and restart the server. Keep all keys outside web/. Set the source language explicitly for languages other than Japanese and English.
3. Choose a tone and optionally enter names as one source = translation pair per line. **Translate all** scans untouched pages and processes them sequentially in numeric filename order. Click **Retry failed** to resubmit unresolved text. Successfully translated lines remain editable. Closing or refreshing clears all dialogue and names.

## OCR and translation

- PaddleOCR PP-OCRv4 mobile detection runs in a Web Worker through ONNX Runtime Web. The browser groups neighboring detection boxes and runs Tesseract.js LSTM recognition on the crops. Japanese uses jpn_vert for vertical regions and jpn for horizontal text. Auto uses Japanese and English data. The first scan downloads the detector, WebAssembly runtimes and selected language files from the same static site. Allow roughly 25–30 MB for an initial Japanese/English scan before browser caching. Large pages, stylized titles, artwork, unusual reading order and furigana can cause misses and false positives. Sound effects can also be detected. No classifier distinguishes them from dialogue.
- The primary is [GPT-5.6 Luna](https://developers.openai.com/api/docs/models/gpt-5.6-luna) with strict [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat). Override OPENAI_MODEL with another Chat Completions model supporting JSON schema. Each page includes up to 12 prior translated lines and 80 glossary entries. Accepted new name pairs must occur in the source and translated text. Existing spellings take precedence. Check the glossary for ambiguous names. It is session-local.
- To connect your model, set FALLBACK_BASE_URL to the server's OpenAI-compatible base URL including /v1, plus FALLBACK_MODEL and optionally FALLBACK_API_KEY. Use HTTPS outside local development. The server must be reachable by the backend. Enable FALLBACK_JSON_ONLY for servers that implement json_object but lack strict schemas. Both LLMs receive the tone, glossary and context.
- Set GOOGLE_TRANSLATE_API_KEY to enable [Google Cloud Translation Basic v2](https://docs.cloud.google.com/translate/docs/reference/rest/v2/translate) as the last provider. It receives only remaining texts and languages and cannot follow the same tone or glossary instructions.
- Missing providers are skipped. A refusal, timeout, HTTP failure, invalid output or missing ID advances only unresolved lines. Each configured provider can receive sensitive text and incur charges. Only enable providers whose terms and data handling suit your content. If all fail the reader keeps the original text visible.

### API

POST JSON to /api/translate with source, target, tone, lines (unique integer id and text), optional context (original and translation) and optional glossary (source and target). Maximum 100 lines, 1,500 characters per line and 12,000 total. Pass the hosted access code as a Bearer token. Successful transport can still return a partial or failed translation. Check the status and each result's success flag.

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

- **Cloudflare Workers with static assets** — From the repository root, use an authenticated Wrangler CLI. Run `npx wrangler deploy`, then `npx wrangler secret put ACCESS_CODE` and `npx wrangler secret put OPENAI_API_KEY`. The Worker rejects hosted translations until both secrets are set. Static files are served from web/. Keep the default same-origin API path.
- **S3 or Cloudflare Pages with a separate API** — Set endpoint in web/config.js to the HTTPS function URL including /api/translate. Publish only the contents of web/ at the site root. Use index.html as the default document. For S3, use CloudFront with a private bucket for HTTPS. Set WEB_ORIGIN on the backend to the exact frontend origin, including the scheme and any nonstandard port.
- **AWS Lambda** — From the project root run `zip -j /tmp/ori-lambda.zip backend/api.js backend/providers.js backend/lambda.js package.json`. Upload this archive to a Node.js 22 Lambda with handler `lambda.handler`, a 120 second timeout and a Function URL using payload v2. Configure the two secrets and WEB_ORIGIN as environment variables. The handler implements CORS, so leave Function URL CORS off. Browser calls use application-level access codes with Function URL auth NONE. Add throttling and budget alerts before exposing it to public traffic.

Use a long random access code for a private pilot. Share it only with trusted testers. The browser prompts on the first hosted translation and holds the code in memory. A shared code is unsuitable for a public launch. Each translated page can incur provider charges. 

## Scope and limits

- JPEG, PNG and WebP, including ZIP archives. Up to 50 MB combined input, 100 pages, 150 MB unpacked, 180 MB of exported PNG data. Large batches can exhaust browser memory, especially on mobile.
- Direct HTTPS image URLs must allow browser CORS. HTML chapter links, authenticated readers and in-place overlays on third-party sites are outside this version.
- Output is capped at 3200 pixels. White rectangles cover detected text. They can obscure textured backgrounds. Region coordinates and translation quality depend on the model. There is no inpainting or manual box adjustment.
- Source pages stay in browser memory. Download ZIP includes pages with translated text.

## Development

Run `npm test` for API tests. With the server running and Chrome installed, run `npm run browser` for real browser OCR tests with simulated translation. The tests use a local sample and intercept translation and remote image requests. They never require provider credentials.

Run `node scripts/art.js` to regenerate both original SVG pages. The static directory includes local DM Sans and IBM Plex Mono fonts and the browser build of fflate with their licenses. No frontend build is required.

## Real manga demo

**Try a sample** opens [Go Go! Encyclopedia Girls, page 1](https://commons.wikimedia.org/wiki/File:Wikipe-tan_manga_page1.jpg) by Kasuga, followed by the original Seaside Line drawing. The unmodified JPEG and the translated adaptations of that page are licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Keep the attribution, source, license and change notice with shared adaptations.

**From URL → Use a real manga URL → Load image** fetches the [direct JPEG](https://upload.wikimedia.org/wikipedia/commons/5/58/Wikipe-tan_manga_page1.jpg) from Wikimedia. A matching SHA-256 fingerprint on a single image enables the built-in translations without an API call. Use Test local OCR to scan the same page. Run `LIVE_URL=1 npm run browser` to include the actual remote fetch.

The renderer sets Japanese in vertical right-to-left columns in tall regions and uses horizontal lines for Thai and English. It segments words and grapheme clusters with Intl.Segmenter. Standalone captions use the same white masks as bubble text. The masks are white and cannot reconstruct artwork.
