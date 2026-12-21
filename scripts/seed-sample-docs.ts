/**
 * Carga los documentos FICTICIOS de evals/docs para un usuario, marcados como
 * `source = 'sample'` (la UI los muestra como "documento de ejemplo").
 * No crea métricas: esas solo salen de preguntas reales.
 *
 *   npm run seed:docs -- tu-email@gmail.com
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { closePool } from "@/lib/db";
import { ingestWithEnv } from "@/lib/services";

async function main() {
  const owner = process.argv[2]?.toLowerCase();
  if (!owner?.includes("@")) throw new Error("Uso: npm run seed:docs -- <email>");
  const dir = join(process.cwd(), "evals", "docs");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".md"))) {
    const r = await ingestWithEnv({
      ownerEmail: owner,
      title: `[Ejemplo] ${file}`,
      source: "sample",
      filename: file,
      mimeType: "text/markdown",
      data: readFileSync(join(dir, file)),
    });
    console.log(`${file}: ${r.chunkCount} fragmentos`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
