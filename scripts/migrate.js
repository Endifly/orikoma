import { readFile } from "node:fs/promises";
import { withDb } from "../backend/db.js";
await withDb(process.env, async (db) =>
  db.query(
    await readFile(new URL("../backend/schema.sql", import.meta.url), "utf8"),
  ),
);
console.log("Orikoma schema ready.");
