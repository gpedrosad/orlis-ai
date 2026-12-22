import { z } from "zod";
import { currentUserEmail } from "@/auth";
import { getPool } from "@/lib/db";
import { classifyApiError } from "@/lib/errors";
import { saveFeedback } from "@/lib/metrics/repository";

export const runtime = "nodejs";

const bodySchema = z.object({ queryId: z.uuid(), helpful: z.boolean() });

export async function POST(req: Request) {
  const email = await currentUserEmail();
  if (!email) return Response.json({ error: "No autenticado" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Feedback inválido." }, { status: 400 });
  try {
    const ok = await saveFeedback(getPool(), email, parsed.data.queryId, parsed.data.helpful);
    return ok
      ? Response.json({ ok: true })
      : Response.json({ error: "Pregunta no encontrada." }, { status: 404 });
  } catch (err) {
    console.error("[feedback] error", err);
    const classified = classifyApiError(err, "No se pudo guardar tu calificación.");
    return Response.json({ error: classified.message, code: classified.code }, { status: classified.status });
  }
}
