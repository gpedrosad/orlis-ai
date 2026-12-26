import type { ConnectionOptions } from "node:tls";
import { SUPABASE_ROOT_CA_2021 } from "@/lib/supabase-ca";

export interface PgConnectionConfig {
  connectionString: string;
  ssl?: ConnectionOptions;
}

/**
 * Modos que pg >= 8.16 trata como `verify-full`: exige una CA pública y rechaza la CA propia
 * de Supabase con SELF_SIGNED_CERT_IN_CHAIN.
 */
const VERIFIED_SSL_MODES = new Set(["prefer", "require", "verify-ca", "verify-full"]);

function isSupabaseHost(host: string): boolean {
  const h = host.toLowerCase();
  return h.endsWith(".supabase.com") || h.endsWith(".supabase.co");
}

/**
 * Configuración de conexión para `pg`. Si DATABASE_URL apunta a Supabase con sslmode=require
 * (o prefer/verify-ca/verify-full), verifica el certificado contra la CA raíz de Supabase en vez
 * de las CA públicas. El resto de las conexiones (por ejemplo locales, sin SSL) no cambia.
 *
 * Se saca `sslmode` de la URL porque pg deja que los parámetros de la URL pisen la opción `ssl`.
 */
export function pgConnectionConfig(connectionString: string): PgConnectionConfig {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return { connectionString };
  }
  const sslmode = url.searchParams.get("sslmode");
  if (!isSupabaseHost(url.hostname) || !sslmode || !VERIFIED_SSL_MODES.has(sslmode)) {
    return { connectionString };
  }
  if (url.searchParams.has("sslrootcert") || url.searchParams.get("uselibpqcompat") === "true") {
    return { connectionString };
  }
  url.searchParams.delete("sslmode");
  return {
    connectionString: url.toString(),
    ssl: { ca: SUPABASE_ROOT_CA_2021, rejectUnauthorized: true },
  };
}
