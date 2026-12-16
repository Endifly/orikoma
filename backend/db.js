import pg from "pg";
import { randomBytes, createHash } from "node:crypto";
export const token = () => randomBytes(32).toString("base64url");
export const digest = (value) =>
  createHash("sha256").update(value).digest("base64url");
export async function withDb(env, fn) {
  const connectionString = env.HYPERDRIVE?.connectionString || env.DATABASE_URL;
  if (!connectionString) throw Error("Missing DATABASE_URL");
  const db = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 6000,
    statement_timeout: 10000,
  });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}
export async function tx(db, fn) {
  await db.query("BEGIN");
  try {
    const result = await fn();
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
}
export const one = async (db, sql, args) => (await db.query(sql, args)).rows[0];
export function webOrigin(env) {
  const url = new URL(
    env.WEB_ORIGIN || "http://localhost:" + (env.PORT || 4173),
  );
  if (url.protocol !== "https:" && url.hostname !== "localhost")
    throw Error("HTTPS required");
  return url.origin;
}
