import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";

export const dynamic = "force-dynamic";

/** For uptime checks. Reports whether the database answers, and how far away it is. */
export async function GET(): Promise<Response> {
  try {
    const db = await getDb();
    await db.execute(sql`select 1`); // opens the connection, so only the next one is timed
    const start = performance.now();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, databaseRoundTripMs: Math.round(performance.now() - start) });
  } catch (error) {
    console.error("health check failed", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
