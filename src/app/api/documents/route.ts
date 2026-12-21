import { currentUserEmail } from "@/auth";
import { getPool } from "@/lib/db";
import { listDocuments } from "@/lib/documents";
import { IngestError, MAX_UPLOAD_BYTES } from "@/lib/ingest/ingest";
import { ingestWithEnv } from "@/lib/services";

export const runtime = "nodejs";

export async function GET() {
  const email = await currentUserEmail();
  if (!email) return Response.json({ error: "No autenticado" }, { status: 401 });
  return Response.json({ documents: await listDocuments(getPool(), email) });
}

export async function POST(req: Request) {
  const email = await currentUserEmail();
  if (!email) return Response.json({ error: "No autenticado" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Falta el archivo" }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return Response.json({ error: "El archivo supera los 15 MB" }, { status: 413 });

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
    if (err instanceof IngestError) return Response.json({ error: err.message }, { status: 400 });
    console.error("[documents] error", err);
    return Response.json({ error: "No se pudo procesar el documento" }, { status: 500 });
  }
}
