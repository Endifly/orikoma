import { route } from "./router.js";
export async function handler(event) {
  const method = event.requestContext.http.method;
  const headers = new Headers(event.headers);
  if (event.cookies) headers.set("cookie", event.cookies.join("; "));
  const response = await route(
    new Request(
      "https://" +
        event.requestContext.domainName +
        event.rawPath +
        "?" +
        (event.rawQueryString || ""),
      {
        method,
        headers,
        body:
          method === "POST"
            ? event.isBase64Encoded
              ? Buffer.from(event.body, "base64")
              : event.body
            : undefined,
      },
    ),
    process.env,
  );
  const cookies = response.headers.getSetCookie();
  response.headers.delete("set-cookie");
  return {
    statusCode: response.status,
    headers: Object.fromEntries(response.headers),
    cookies,
    body: await response.text(),
  };
}
