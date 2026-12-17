import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";

interface JournalEntry {
  idx: number;
  when: number;
  tag: string;
}

const args = process.argv.slice(2);
const stepsIndex = args.indexOf("--steps");
const steps = stepsIndex >= 0 ? Number.parseInt(args[stepsIndex + 1] ?? "1", 10) : 1;
const confirmed = args.includes("--yes");
if (!Number.isInteger(steps) || steps < 1) {
  process.stderr.write("Uso: rollback.ts [--steps N] --yes\n");
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  process.stderr.write("DATABASE_URL é obrigatório para rollback.\n");
  process.exit(1);
}

const apiRoot = fileURLToPath(new URL("../../", import.meta.url));
const journalPath = path.join(apiRoot, "drizzle/meta/_journal.json");
const journal = JSON.parse(await readFile(journalPath, "utf8")) as {
  entries: Array<JournalEntry>;
};
const byWhen = new Map(journal.entries.map((entry) => [entry.when, entry]));

const pool = new Pool({ connectionString: databaseUrl });
const client = await pool.connect();
try {
  const applied = await client.query<{ id: number; created_at: string }>(
    "SELECT id, created_at FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT $1",
    [steps],
  );
  if (applied.rows.length === 0) {
    process.stdout.write("Nenhuma migração aplicada para reverter.\n");
    process.exitCode = 0;
  } else {
    const targets = applied.rows.map((row) => {
      const entry = byWhen.get(Number(row.created_at));
      if (!entry) {
        throw new Error(`Migração aplicada sem entrada no journal: ${row.created_at}`);
      }
      return { rowId: row.id, tag: entry.tag };
    });

    if (!confirmed) {
      process.stdout.write(
        `${JSON.stringify({
          dryRun: true,
          message: "Use --yes para executar o rollback.",
          targets: targets.map((target) => target.tag),
        })}\n`,
      );
      process.exitCode = 0;
    } else {
      for (const target of targets) {
        const downPath = path.join(apiRoot, "drizzle/rollback", `${target.tag}.down.sql`);
        const sqlText = await readFile(downPath, "utf8");
        const statements = sqlText
          .split("--> statement-breakpoint")
          .map((statement) => statement.trim())
          .filter(Boolean);
        await client.query("BEGIN");
        try {
          for (const statement of statements) {
            await client.query(statement);
          }
          await client.query("DELETE FROM drizzle.__drizzle_migrations WHERE id = $1", [
            target.rowId,
          ]);
          await client.query("COMMIT");
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        }
        process.stdout.write(`${JSON.stringify({ rolledBack: target.tag })}\n`);
      }
    }
  }
} finally {
  client.release();
  await pool.end();
}
