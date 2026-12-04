import { loadEnv } from "./env";

loadEnv();

/** Seed an empty database (no-op when devices exist). Pass --reset to wipe and reload the demo data. */
async function main() {
  const { dbMode, getDb } = await import("../src/server/db/client");
  const { resetDemoData, seedDatabase } = await import("../src/server/db/seed");
  const schema = await import("../src/server/db/schema");
  const db = await getDb();
  if (process.argv.includes("--reset")) {
    await resetDemoData(db);
    console.log(`Demo data reset (${dbMode()}).`);
  } else if ((await db.$count(schema.devices)) === 0) {
    const r = await seedDatabase(db);
    console.log(`Seeded ${r.devices} devices (${dbMode()}).`);
  } else {
    console.log("Database already has devices; nothing to do. Use --reset to reload the demo data.");
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
