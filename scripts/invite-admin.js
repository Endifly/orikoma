import { withDb, token, digest, webOrigin } from "../backend/db.js";
const name = process.argv.slice(2).join(" ").trim();
if (!name || name.length > 64)
  throw Error(
    "Usage: npm run admin:invite -- 'Admin name' (up to 64 characters)",
  );
const secret = token(),
  origin = webOrigin(process.env);
await withDb(process.env, (db) =>
  db.query(
    "INSERT INTO ori_invites VALUES($1,$2,now()+interval '15 minutes')",
    [digest(secret), name],
  ),
);
console.log(
  "Single use · expires in 15 minutes\n" +
    origin +
    "/admin.html#invite=" +
    secret,
);
