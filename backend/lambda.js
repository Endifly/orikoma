import { translate } from "./api.js";
export async function handler(event) {
  const method = event.requestContext.http.method;
  const response = await translate(
    new Request("https://" + event.requestContext.domainName + event.rawPath, {
      method,
      headers: event.headers,
      body:
        method === "POST"
          ? event.isBase64Encoded
            ? Buffer.from(event.body, "base64")
            : event.body
          : undefined,
    }),
    process.env,
  );
  return {
    statusCode: response.status,
    headers: Object.fromEntries(response.headers),
    body: await response.text(),
  };
}
