import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;
/** Either the pool or an open transaction, so helpers can run inside both. */
export type Executor = Pick<Database, "select" | "insert" | "update" | "delete" | "execute">;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

export class ConfigurationError extends Error {
  override name = "ConfigurationError";
}

export async function connectPostgres(url: string): Promise<{ db: Database; close: () => Promise<void> }> {
  const [{ drizzle }, { default: postgres }] = await Promise.all([
    import("drizzle-orm/postgres-js"),
    import("postgres"),
  ]);
  // prepare: false keeps this working behind transaction poolers such as PgBouncer.
  const sql = postgres(url, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10 });
  return { db: drizzle(sql, { schema }) as unknown as Database, close: () => sql.end() };
}

/** Embedded Postgres for development and tests. Pass no directory for an in-memory database. */
export async function connectPglite(dataDir?: string): Promise<{ db: Database; close: () => Promise<void> }> {
  const [{ drizzle }, { migrate }, { PGlite }] = await Promise.all([
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
    import("@electric-sql/pglite"),
  ]);
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return { db: db as unknown as Database, close: () => client.close() };
}

async function open(): Promise<Database> {
  const url = process.env.DATABASE_URL;
  if (url) return (await connectPostgres(url)).db;
  if (process.env.NODE_ENV === "production") {
    throw new ConfigurationError("DATABASE_URL is not set. PGlite is for local development only.");
  }
  const { db } = await connectPglite(path.join(process.cwd(), ".pglite"));
  const { seedIfEmpty } = await import("./seed");
  await seedIfEmpty(db);
  return db;
}

// Kept on globalThis so hot reload reuses the connection instead of opening another.
const store = globalThis as typeof globalThis & { __leakguardDb?: Promise<Database> };

export function getDb(): Promise<Database> {
  store.__leakguardDb ??= open().catch((error) => {
    store.__leakguardDb = undefined; // let the next request try again
    throw error;
  });
  return store.__leakguardDb;
}

const DEV_HMAC_KEY = "local-development-only";

export function getHmacKey(): string {
  const key = process.env.LEAKGUARD_HMAC_KEY;
  if (key) return key;
  if (process.env.NODE_ENV === "production") {
    throw new ConfigurationError("LEAKGUARD_HMAC_KEY is not set.");
  }
  return DEV_HMAC_KEY;
}
