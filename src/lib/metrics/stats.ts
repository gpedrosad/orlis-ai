/** Fila de query_logs usada para calcular métricas (valores reales, nunca inventados). */
export interface QueryLogRow {
  latencyMs: number;
  retrievalMs: number;
  llmMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  feedbackHelpful: boolean | null;
  error: string | null;
}

export interface MetricsSummary {
  count: number;
  errors: number;
  latency: { avg: number | null; p50: number | null; p95: number | null };
  avgRetrievalMs: number | null;
  avgLlmMs: number | null;
  tokens: { input: number; output: number; withData: number };
  cost: { total: number; avgPerQuery: number | null; withData: number; unknown: number };
  feedback: { helpful: number; notHelpful: number; none: number; helpfulRate: number | null };
}

/** Percentil por el método "nearest rank". */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function summarize(rows: QueryLogRow[]): MetricsSummary {
  const latencies = rows.map((r) => r.latencyMs);
  // Las preguntas fallidas se guardan con 0 ms por etapa porque no se midieron: no se promedian.
  const measured = rows.filter((r) => !r.error);
  const withTokens = rows.filter((r) => r.inputTokens !== null && r.outputTokens !== null);
  const withCost = rows.filter((r) => r.costUsd !== null);
  const totalCost = withCost.reduce((s, r) => s + (r.costUsd ?? 0), 0);
  const helpful = rows.filter((r) => r.feedbackHelpful === true).length;
  const notHelpful = rows.filter((r) => r.feedbackHelpful === false).length;
  const rated = helpful + notHelpful;
  return {
    count: rows.length,
    errors: rows.filter((r) => r.error).length,
    latency: { avg: avg(latencies), p50: percentile(latencies, 50), p95: percentile(latencies, 95) },
    avgRetrievalMs: avg(measured.map((r) => r.retrievalMs)),
    avgLlmMs: avg(measured.map((r) => r.llmMs)),
    tokens: {
      input: withTokens.reduce((s, r) => s + (r.inputTokens ?? 0), 0),
      output: withTokens.reduce((s, r) => s + (r.outputTokens ?? 0), 0),
      withData: withTokens.length,
    },
    cost: {
      total: totalCost,
      avgPerQuery: withCost.length ? totalCost / withCost.length : null,
      withData: withCost.length,
      unknown: rows.length - withCost.length,
    },
    feedback: {
      helpful,
      notHelpful,
      none: rows.length - rated,
      helpfulRate: rated ? helpful / rated : null,
    },
  };
}
