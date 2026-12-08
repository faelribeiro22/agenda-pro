import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { tenants } from "./schema.js";

const schema = { tenants };

/**
 * Creates a Drizzle client for the given PostgreSQL connection string.
 * Intentionally not instantiated at module load / boot time: callers create
 * it only when a database connection is actually required (no DB needed to
 * boot the API or run unit tests).
 */
export function createDb(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl });
  return drizzle(pool, { schema });
}

export type Database = ReturnType<typeof createDb>;
