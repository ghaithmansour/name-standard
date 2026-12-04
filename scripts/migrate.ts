import { loadEnv } from "./env";

loadEnv();

async function main() {
  const { dbMode, getDb, migrateDb } = await import("../src/server/db/client");
  const mode = dbMode();
  const db = await getDb();
  if (mode === "postgres") await migrateDb(db, "postgres");
  console.log(`Migrations applied (${mode}).`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
