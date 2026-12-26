import { Pool } from "pg";
import { pgConnectionConfig } from "@/lib/pg-connection";

let pool: Pool | null = null;

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

/** Pool perezoso y único por proceso. */
export function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("Falta DATABASE_URL");
    pool = new Pool({ ...pgConnectionConfig(connectionString), max: 5 });
    // Si Postgres corta una conexión ociosa (reinicio, failover), el pool la descarta solo; sin
    // este listener, el evento "error" sería una excepción no capturada del proceso.
    pool.on("error", (err) => console.error("[db] conexión ociosa perdida:", err.message));
  }
  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

/** Formato de literal de pgvector: '[0.1,0.2,...]'. */
export function toVectorLiteral(v: number[]): string {
  return `[${v.join(",")}]`;
}
