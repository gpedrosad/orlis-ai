/**
 * Evals de Orlis: ingiere evals/docs en un vector store en memoria, hace las
 * preguntas de evals/dataset.json y mide aciertos (recuperación, respuesta y cita).
 *
 *   npm run eval:mock   → LLM simulado + embeddings locales (sin red, sin key; lo usa la CI)
 *   npm run eval        → OpenRouter real (requiere OPENROUTER_API_KEY; registra costo y latencia)
 *
 * Sale con código 1 si la tasa de aciertos queda bajo EVAL_MIN_PASS_RATE (default 0.8).
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createEmbeddingProvider, HashEmbeddingProvider } from "@/lib/embeddings";
import { aggregate, scoreCase, type EvalCase, type EvalScore } from "@/lib/evals/scoring";
import { ingestDocument } from "@/lib/ingest/ingest";
import { createChatProvider, MockChatProvider } from "@/lib/llm";
import { askQuestion } from "@/lib/rag/answer";
import { InMemoryVectorStore } from "@/lib/store/memory";

const OWNER = "evals@orlis.local";
const ROOT = join(process.cwd(), "evals");

async function main() {
  const mock = process.argv.includes("--mock");
  const embedder = mock ? new HashEmbeddingProvider() : createEmbeddingProvider();
  const llm = mock ? new MockChatProvider() : createChatProvider();
  const store = new InMemoryVectorStore();
  const minPassRate = Number(process.env.EVAL_MIN_PASS_RATE || 0.8);

  for (const file of readdirSync(join(ROOT, "docs")).filter((f) => f.endsWith(".md")).sort()) {
    await ingestDocument(
      { store, embedder },
      {
        ownerEmail: OWNER,
        title: file,
        source: "sample",
        filename: file,
        mimeType: "text/markdown",
        data: readFileSync(join(ROOT, "docs", file)),
      },
    );
  }

  const { cases } = JSON.parse(readFileSync(join(ROOT, "dataset.json"), "utf8")) as { cases: EvalCase[] };
  const scores: (EvalScore & { answer: string; latencyMs: number; costUsd: number | null })[] = [];
  for (const c of cases) {
    const r = await askQuestion({ store, embedder, llm }, { ownerEmail: OWNER, question: c.question, k: 4 });
    const score = scoreCase(c, {
      answer: r.answer,
      retrievedTitles: r.sources.map((s) => s.documentTitle),
      citedTitles: r.citations.map((x) => x.documentTitle),
    });
    scores.push({ ...score, answer: r.answer, latencyMs: r.latencyMs, costUsd: r.costUsd });
    const mark = score.pass ? "OK  " : "FAIL";
    console.log(`${mark} ${c.id.padEnd(24)} ${r.latencyMs}ms  ${r.answer.replace(/\s+/g, " ").slice(0, 90)}`);
    if (!score.pass) {
      console.log(
        `     retrieval=${score.retrievalHit} answer=${score.answerCorrect} citation=${score.citationCorrect} missing=${JSON.stringify(score.missing)}`,
      );
    }
  }

  const summary = aggregate(scores);
  const knownCosts = scores.filter((s) => s.costUsd !== null);
  const report = {
    mode: mock ? "mock" : "real",
    model: llm.model,
    embeddingModel: embedder.model,
    ...summary,
    totalCostUsd: knownCosts.length === scores.length ? knownCosts.reduce((a, s) => a + (s.costUsd ?? 0), 0) : null,
    avgLatencyMs: scores.reduce((a, s) => a + s.latencyMs, 0) / Math.max(1, scores.length),
    cases: scores,
  };
  writeFileSync(join(ROOT, "report.json"), JSON.stringify(report, null, 2));

  const pct = (x: number | null) => (x === null ? "n/a" : `${(x * 100).toFixed(0)}%`);
  console.log(
    `\nModo ${report.mode} · ${summary.passed}/${summary.total} casos OK (${pct(summary.passRate)}) · ` +
      `recuperación ${pct(summary.retrievalHitRate)} · respuesta ${pct(summary.answerAccuracy)} · ` +
      `citas ${pct(summary.citationAccuracy)}`,
  );
  if (summary.passRate < minPassRate) {
    console.error(`Tasa de aciertos ${pct(summary.passRate)} menor al mínimo ${pct(minPassRate)}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
