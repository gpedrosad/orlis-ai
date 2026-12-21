import { z } from "zod";
import { currentUserEmail } from "@/auth";
import { embeddingConfig, llmConfig } from "@/lib/config";
import { getPool } from "@/lib/db";
import { recordFailedQuery, recordQuery } from "@/lib/metrics/repository";
import { askWithEnv } from "@/lib/services";

export const runtime = "nodejs";

const bodySchema = z.object({
  question: z.string().trim().min(3).max(2000),
  documentIds: z.array(z.uuid()).max(50).optional(),
});

export async function POST(req: Request) {
  const email = await currentUserEmail();
  if (!email) return Response.json({ error: "No autenticado" }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Pregunta inválida" }, { status: 400 });
  const { question, documentIds } = parsed.data;

  const started = performance.now();
  try {
    const result = await askWithEnv({ ownerEmail: email, question, documentIds });
    const queryId = await recordQuery(getPool(), email, question, result);
    return Response.json({
      queryId,
      answer: result.answer,
      citations: result.citations,
      metrics: {
        model: result.model,
        latencyMs: result.latencyMs,
        retrievalMs: result.retrievalMs,
        llmMs: result.llmMs,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        costUsd: result.costUsd,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[ask] error", message);
    try {
      await recordFailedQuery(getPool(), email, question, {
        model: safe(() => llmConfig().model),
        embeddingModel: safe(() => embeddingConfig().model),
        latencyMs: Math.round(performance.now() - started),
        error: message,
      });
    } catch {
      // Si la base no está disponible, no hay dónde registrar: se informa el error original.
    }
    return Response.json({ error: "No se pudo responder la pregunta", detail: message }, { status: 500 });
  }
}

function safe(fn: () => string): string {
  try {
    return fn();
  } catch {
    return "desconocido";
  }
}
