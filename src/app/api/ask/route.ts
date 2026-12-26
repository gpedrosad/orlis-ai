import { z } from "zod";
import { currentUserEmail } from "@/auth";
import { embeddingConfig, llmConfig } from "@/lib/config";
import { getPool } from "@/lib/db";
import { classifyApiError } from "@/lib/errors";
import { recordFailedQuery, recordQuery } from "@/lib/metrics/repository";
import { makeSnippet } from "@/lib/rag/citations";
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
  if (!parsed.success) {
    const onlyDocumentIds = parsed.error.issues.every((i) => i.path[0] === "documentIds");
    const error = onlyDocumentIds
      ? "La selección de documentos no es válida. Elegí hasta 50 documentos de tu biblioteca."
      : "Escribí una pregunta de entre 3 y 2000 caracteres.";
    return Response.json({ error }, { status: 400 });
  }
  const { question, documentIds } = parsed.data;

  const started = performance.now();
  try {
    const result = await askWithEnv({ ownerEmail: email, question, documentIds });
    const queryId = await recordQuery(getPool(), email, question, result);
    return Response.json({
      queryId,
      answer: result.answer,
      citations: result.citations,
      invalidCitations: result.invalidCitations,
      noDocuments: result.sources.length === 0,
      truncated: result.truncated,
      retrievedSources: result.sources.map((s, i) => ({
        n: i + 1,
        documentId: s.documentId,
        documentTitle: s.documentTitle,
        page: s.page,
        chunkIndex: s.chunkIndex,
        snippet: makeSnippet(s.content, 200),
        score: Number(s.score.toFixed(4)),
      })),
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
    const classified = classifyApiError(err, "No se pudo responder la pregunta por un error interno. Intentá de nuevo.");
    return Response.json({ error: classified.message, code: classified.code }, { status: classified.status });
  }
}

function safe(fn: () => string): string {
  try {
    return fn();
  } catch {
    return "desconocido";
  }
}
