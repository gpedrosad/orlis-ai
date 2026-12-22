import { z } from "zod";
import { currentUserEmail } from "@/auth";
import { getPool } from "@/lib/db";
import { deleteDocument } from "@/lib/documents";
import { classifyApiError } from "@/lib/errors";

export const runtime = "nodejs";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const email = await currentUserEmail();
  if (!email) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "Identificador de documento inválido." }, { status: 400 });
  try {
    const ok = await deleteDocument(getPool(), email, id);
    return ok ? Response.json({ ok: true }) : Response.json({ error: "Documento no encontrado." }, { status: 404 });
  } catch (err) {
    console.error("[documents:delete] error", err);
    const classified = classifyApiError(err, "No se pudo borrar el documento.");
    return Response.json({ error: classified.message, code: classified.code }, { status: classified.status });
  }
}
