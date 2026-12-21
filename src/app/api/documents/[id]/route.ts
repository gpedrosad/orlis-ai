import { currentUserEmail } from "@/auth";
import { getPool } from "@/lib/db";
import { deleteDocument } from "@/lib/documents";

export const runtime = "nodejs";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const email = await currentUserEmail();
  if (!email) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Id inválido" }, { status: 400 });
  const ok = await deleteDocument(getPool(), email, id);
  return ok ? Response.json({ ok: true }) : Response.json({ error: "No encontrado" }, { status: 404 });
}
