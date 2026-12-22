import { currentUserEmail } from "@/auth";
import { getPool } from "@/lib/db";
import { listDocuments } from "@/lib/documents";
import { classifyApiError } from "@/lib/errors";
import { MAX_UPLOAD_BYTES } from "@/lib/ingest/ingest";
import { ingestWithEnv } from "@/lib/services";

export const runtime = "nodejs";

export async function GET() {
  const email = await currentUserEmail();
  if (!email) return Response.json({ error: "No autenticado" }, { status: 401 });
  try {
    return Response.json({ documents: await listDocuments(getPool(), email) });
  } catch (err) {
    console.error("[documents:get] error", err);
    const classified = classifyApiError(err, "No se pudieron listar los documentos.");
    return Response.json({ error: classified.message, code: classified.code }, { status: classified.status });
  }
}

export async function POST(req: Request) {
  const email = await currentUserEmail();
  if (!email) return Response.json({ error: "No autenticado" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Falta seleccionar un archivo." }, { status: 400 });
  if (file.size === 0) return Response.json({ error: "El archivo está vacío." }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return Response.json({ error: "El archivo supera los 15 MB." }, { status: 413 });

  const rawTitle = form?.get("title");
  const title = (typeof rawTitle === "string" && rawTitle.trim()) || file.name || "Documento sin título";
  try {
    const result = await ingestWithEnv({
      ownerEmail: email,
      title: title.slice(0, 200),
      source: "upload",
      filename: file.name,
      mimeType: file.type,
      data: new Uint8Array(await file.arrayBuffer()),
    });
    return Response.json(result, { status: 201 });
  } catch (err) {
    const classified = classifyApiError(err, "No se pudo procesar el documento. Intentá de nuevo.");
    if (classified.status >= 500) console.error("[documents:post] error", err);
    return Response.json({ error: classified.message, code: classified.code }, { status: classified.status });
  }
}
