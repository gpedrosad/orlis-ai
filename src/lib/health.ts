import { Client } from "pg";
import { pgConnectionConfig } from "@/lib/pg-connection";

export const DB_CHECK_TIMEOUT_MS = 2000;

/** Estado de la base apto para publicar: nunca incluye el mensaje del error ni datos de conexión. */
export type DatabaseStatus = "ok" | "unreachable" | "timeout" | "not_configured";

let inFlight: Promise<DatabaseStatus> | null = null;

/**
 * Comprueba la base con `SELECT 1`. `DB_CHECK_TIMEOUT_MS` es el plazo total (conexión + consulta).
 * Usa una conexión propia para no dar un falso negativo cuando el pool está ocupado con ingestas, y
 * las llamadas simultáneas comparten la misma comprobación: el endpoint es público y no debe poder
 * agotar las conexiones de Postgres.
 */
export function checkDatabase(timeoutMs = DB_CHECK_TIMEOUT_MS): Promise<DatabaseStatus> {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) return Promise.resolve("not_configured");
  inFlight ??= probe(connectionString, timeoutMs).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function probe(connectionString: string, timeoutMs: number): Promise<DatabaseStatus> {
  let client: Client;
  try {
    client = new Client({ ...pgConnectionConfig(connectionString), connectionTimeoutMillis: timeoutMs });
  } catch {
    return "unreachable"; // DATABASE_URL mal formada
  }
  // Sin listener, un corte de conexión posterior sería una excepción no capturada.
  client.on("error", () => {});

  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<DatabaseStatus>((resolve) => {
    timer = setTimeout(() => resolve("timeout"), timeoutMs);
  });
  // Nunca rechaza: si pierde la carrera, su error tardío ya está manejado.
  const query = client
    .connect()
    .then(() => client.query("SELECT 1"))
    .then(
      (): DatabaseStatus => "ok",
      (): DatabaseStatus => "unreachable",
    );
  try {
    return await Promise.race([query, deadline]);
  } finally {
    clearTimeout(timer);
    // Sin await: cerrar no debe demorar la respuesta. Con una consulta colgada, pg destruye el socket.
    void client.end().catch(() => {});
  }
}
