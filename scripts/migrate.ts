/** Aplica db/migrations/*.sql en orden (idempotentes). Uso: npm run db:migrate */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { closePool, getPool } from "@/lib/db";

export async function migrate(): Promise<string[]> {
  const dir = join(process.cwd(), "db", "migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const pool = getPool();
  for (const f of files) await pool.query(readFileSync(join(dir, f), "utf8"));
  return files;
}

if (process.argv[1]?.endsWith("migrate.ts")) {
  migrate()
    .then((files) => console.log(`Migraciones aplicadas: ${files.join(", ")}`))
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => closePool());
}
