import { describe, expect, it } from "vitest";
import { percentile, summarize, type QueryLogRow } from "@/lib/metrics/stats";
import { costFromPricing } from "@/lib/llm/cost";

const row = (over: Partial<QueryLogRow>): QueryLogRow => ({
  latencyMs: 100,
  retrievalMs: 20,
  llmMs: 80,
  inputTokens: 100,
  outputTokens: 50,
  costUsd: 0.001,
  feedbackHelpful: null,
  error: null,
  ...over,
});

describe("métricas", () => {
  it("percentil nearest-rank", () => {
    expect(percentile([], 50)).toBeNull();
    expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
  });

  it("resume sin inventar: costos desconocidos no suman ni se promedian", () => {
    const s = summarize([
      row({ latencyMs: 100, costUsd: 0.002, feedbackHelpful: true }),
      row({ latencyMs: 300, costUsd: null, feedbackHelpful: false }),
      row({ latencyMs: 200, costUsd: 0.004, inputTokens: null, error: "timeout" }),
    ]);
    expect(s.count).toBe(3);
    expect(s.errors).toBe(1);
    expect(s.latency.avg).toBe(200);
    expect(s.latency.p50).toBe(200);
    expect(s.cost.total).toBeCloseTo(0.006);
    expect(s.cost.avgPerQuery).toBeCloseTo(0.003);
    expect(s.cost.unknown).toBe(1);
    expect(s.tokens).toEqual({ input: 200, output: 100, withData: 2 });
    expect(s.feedback).toEqual({ helpful: 1, notHelpful: 1, none: 1, helpfulRate: 0.5 });
  });

  it("las preguntas fallidas no bajan los promedios por etapa, que no llegaron a medirse", () => {
    const s = summarize([row({ retrievalMs: 20, llmMs: 80 }), row({ retrievalMs: 0, llmMs: 0, error: "timeout" })]);
    expect(s.avgRetrievalMs).toBe(20);
    expect(s.avgLlmMs).toBe(80);
    expect(summarize([row({ retrievalMs: 0, llmMs: 0, error: "timeout" })]).avgLlmMs).toBeNull();
  });

  it("vacío: todo nulo o cero", () => {
    const s = summarize([]);
    expect(s.count).toBe(0);
    expect(s.latency.avg).toBeNull();
    expect(s.cost.avgPerQuery).toBeNull();
    expect(s.feedback.helpfulRate).toBeNull();
  });

  it("costo por precios configurados, o null si falta un dato", () => {
    expect(costFromPricing(1_000_000, 500_000, 0.1, 0.4)).toBeCloseTo(0.3);
    expect(costFromPricing(1000, null, 0.1, 0.4)).toBeNull();
    expect(costFromPricing(1000, 10, null, 0.4)).toBeNull();
  });
});
