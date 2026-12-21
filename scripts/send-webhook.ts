/**
 * Envía un archivo al webhook de ingesta, firmado con WEBHOOK_SECRET.
 *
 *   WEBHOOK_SECRET=... npm run webhook:send -- http://localhost:3000 ana@example.com ./notas.md "Mis notas"
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { DELIVERY_HEADER, SIGNATURE_HEADER, signPayload, TIMESTAMP_HEADER } from "@/lib/webhook/signature";

async function main() {
  const [baseUrl, ownerEmail, path, title] = process.argv.slice(2);
  const secret = process.env.WEBHOOK_SECRET;
  if (!baseUrl || !ownerEmail || !path || !secret) {
    throw new Error("Uso: WEBHOOK_SECRET=... npm run webhook:send -- <baseUrl> <email> <archivo> [título]");
  }
  const data = readFileSync(path);
  const isPdf = path.toLowerCase().endsWith(".pdf");
  const payload = {
    ownerEmail,
    title: title ?? basename(path),
    filename: basename(path),
    ...(isPdf ? { contentBase64: data.toString("base64"), mimeType: "application/pdf" } : { text: data.toString("utf8") }),
  };
  const body = JSON.stringify(payload);
  const ts = String(Math.floor(Date.now() / 1000));
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/webhooks/ingest`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [SIGNATURE_HEADER]: signPayload(secret, ts, body),
      [TIMESTAMP_HEADER]: ts,
      [DELIVERY_HEADER]: randomUUID(),
    },
    body,
  });
  console.log(res.status, await res.text());
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
