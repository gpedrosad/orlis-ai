import type { Pool } from "pg";
import type { AskResult } from "@/lib/rag/answer";
import type { QueryLogRow } from "./stats";

export async function recordQuery(
  pool: Pool,
  userEmail: string,
  question: string,
  r: AskResult,
): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO query_logs
       (user_email, question, answer, model, embedding_model, latency_ms, retrieval_ms, llm_ms,
        input_tokens, output_tokens, cost_usd, cost_source, citations, retrieved_chunks)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14)
     RETURNING id`,
    [
      userEmail,
      question,
      r.answer,
      r.model,
      r.embeddingModel,
      r.latencyMs,
      r.retrievalMs,
      r.llmMs,
      r.inputTokens,
      r.outputTokens,
      r.costUsd,
      r.costSource,
      JSON.stringify(r.citations),
      r.sources.length,
    ],
  );
  return rows[0].id;
}

/** Registra también las preguntas que fallaron: la tasa de error es una métrica real. */
export async function recordFailedQuery(
  pool: Pool,
  userEmail: string,
  question: string,
  info: { model: string; embeddingModel: string; latencyMs: number; error: string },
): Promise<void> {
  await pool.query(
    `INSERT INTO query_logs
       (user_email, question, answer, model, embedding_model, latency_ms, retrieval_ms, llm_ms, error)
     VALUES ($1,$2,'',$3,$4,$5,0,0,$6)`,
    [userEmail, question, info.model, info.embeddingModel, info.latencyMs, info.error.slice(0, 500)],
  );
}

/** Guarda el feedback sí/no. Solo el autor de la pregunta puede calificarla. */
export async function saveFeedback(
  pool: Pool,
  userEmail: string,
  queryId: string,
  helpful: boolean,
): Promise<boolean> {
  const res = await pool.query(
    `UPDATE query_logs SET feedback_helpful = $3, feedback_at = now()
      WHERE id = $1 AND user_email = $2`,
    [queryId, userEmail, helpful],
  );
  return (res.rowCount ?? 0) > 0;
}

export interface RecentQuery extends QueryLogRow {
  id: string;
  question: string;
  model: string;
  createdAt: Date;
}

export async function listQueryLogs(pool: Pool, userEmail: string, limit = 1000): Promise<RecentQuery[]> {
  const { rows } = await pool.query<{
    id: string;
    question: string;
    model: string;
    latency_ms: number;
    retrieval_ms: number;
    llm_ms: number;
    input_tokens: number | null;
    output_tokens: number | null;
    cost_usd: string | null;
    feedback_helpful: boolean | null;
    error: string | null;
    created_at: Date;
  }>(
    `SELECT id, question, model, latency_ms, retrieval_ms, llm_ms, input_tokens, output_tokens,
            cost_usd, feedback_helpful, error, created_at
       FROM query_logs WHERE user_email = $1
      ORDER BY created_at DESC LIMIT $2`,
    [userEmail, limit],
  );
  return rows.map((r) => ({
    id: r.id,
    question: r.question,
    model: r.model,
    createdAt: r.created_at,
    latencyMs: r.latency_ms,
    retrievalMs: r.retrieval_ms,
    llmMs: r.llm_ms,
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    // numeric llega como string desde pg
    costUsd: r.cost_usd === null ? null : Number(r.cost_usd),
    feedbackHelpful: r.feedback_helpful,
    error: r.error,
  }));
}
