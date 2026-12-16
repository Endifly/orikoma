import { randomBytes } from "node:crypto";
import { appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const pass = process.env.POSTGRES_PASSWORD || randomBytes(24).toString("hex");
const url =
  "postgres://ori:" + encodeURIComponent(pass) + "@127.0.0.1:55439/orikoma";
if (process.env.DATABASE_URL && process.env.DATABASE_URL !== url)
  throw Error(
    "A different DATABASE_URL is configured. Run npm run db:migrate for that database.",
  );
if (!process.env.POSTGRES_PASSWORD)
  appendFileSync(".env", "\nPOSTGRES_PASSWORD=" + pass + "\n", { mode: 0o600 });
if (!process.env.DATABASE_URL)
  appendFileSync(".env", "\nDATABASE_URL=" + url + "\n", { mode: 0o600 });
execFileSync("docker", ["compose", "up", "-d", "--wait", "db"], {
  stdio: "inherit",
});
process.env.DATABASE_URL = url;
await import("./migrate.js");
