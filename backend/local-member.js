// Imported exclusively by the loopback development server.
import { one } from "./db.js";
export function localMember(request, env) {
  const localOrigin = "http://localhost:" + (env.PORT || 4173);
  if (
    env.NODE_ENV === "production" ||
    env.LOCAL_LOGIN === "false" ||
    !env.DATABASE_URL ||
    env.HYPERDRIVE ||
    new URL(request.url).origin !== localOrigin ||
    (env.WEB_ORIGIN || localOrigin) !== localOrigin ||
    (env.API_ORIGIN || localOrigin) !== localOrigin
  )
    return;
  const dbUrl = new URL(env.DATABASE_URL);
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(dbUrl.hostname) ||
    dbUrl.searchParams.has("host")
  )
    return;
  return async (db) => {
    const id = "00000000-0000-4000-8000-000000000001";
    await db.query(
      "INSERT INTO ori_users(id,role,display_name) VALUES($1,'member','Local developer') ON CONFLICT(id) DO NOTHING",
      [id],
    );
    const member = await one(
      db,
      "SELECT id FROM ori_users WHERE id=$1 AND role='member' FOR UPDATE",
      [id],
    );
    if (!member) throw Error("Development member unavailable");
    return member.id;
  };
}
