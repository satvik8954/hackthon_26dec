import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { Database } from "../src/lib/db/client";
import * as schema from "../src/lib/db/schema";
import { seedIfEmpty } from "../src/lib/db/seed";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.warn("DATABASE_URL is not set, so no migrations ran. The app will show a setup message until it is.");
    return;
  }
  const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
  try {
    const db = drizzle(sql, { schema });
    await migrate(db, { migrationsFolder: "drizzle" });
    const seeded = await seedIfEmpty(db as unknown as Database);
    console.log(seeded ? "Migrated and seeded the demo directory." : "Migrated. Existing data kept.");
  } finally {
    await sql.end();
  }
}

main().catch((error) => {
  console.error("Migration failed:", error);
  process.exit(1);
});
