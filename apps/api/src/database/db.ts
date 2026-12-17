import { Injectable, Logger } from "@nestjs/common";
import type { OnModuleDestroy } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";

export type Database = NodePgDatabase<typeof schema>;
export type DbTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export function createPool(databaseUrl: string): Pool {
  return new Pool({
    connectionString: databaseUrl,
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
  });
}

export function createDb(pool: Pool): Database {
  return drizzle(pool, { schema });
}

/**
 * Pool e client Drizzle criados sob demanda. A API sobe e responde /health
 * mesmo sem banco configurado; a conexão só é aberta na primeira query.
 */
@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private pool: Pool | null = null;
  private dbInstance: Database | null = null;
  private readonly logger = new Logger(DatabaseService.name);

  constructor(private readonly databaseUrl: string) {}

  getDb(): Database {
    if (!this.dbInstance) {
      const url = this.databaseUrl;
      if (!url) {
        throw new Error("DATABASE_URL is not configured");
      }
      this.pool = createPool(url);
      this.pool.on("error", (error) => {
        this.logger.error(`Unexpected PostgreSQL pool error: ${error.message}`);
      });
      this.dbInstance = createDb(this.pool);
    }
    return this.dbInstance;
  }

  async transaction<T>(fn: (tx: DbTransaction) => Promise<T>): Promise<T> {
    return this.getDb().transaction(async (tx) => fn(tx));
  }

  /**
   * Executa um bloco com os settings de sessão informados, sempre via
   * `set_config(..., true)` (equivalente a SET LOCAL). Os settings expiram no
   * commit/rollback e nunca retornam ao pool.
   */
  async withSessionSettings<T>(
    settings: Record<string, string | undefined>,
    fn: (tx: DbTransaction) => Promise<T>,
  ): Promise<T> {
    return this.transaction(async (tx) => {
      for (const [key, value] of Object.entries(settings)) {
        if (value === undefined || value === "") {
          continue;
        }
        // `set_config` aceita parâmetros; SET LOCAL não. O terceiro argumento
        // `true` garante escopo transacional.
        await tx.execute(sql`select set_config(${key}, ${value}, true)`);
      }
      return fn(tx);
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
      this.dbInstance = null;
    }
  }
}
