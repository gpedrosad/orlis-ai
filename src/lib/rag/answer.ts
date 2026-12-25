import type { EmbeddingProvider } from "@/lib/embeddings/types";
import type { ChatProvider } from "@/lib/llm/types";
import type { ScoredChunk, VectorStore } from "@/lib/store/types";
import { resolveCitations, stripInvalidCitations, type Citation } from "./citations";
import { buildAnswerPrompt } from "./prompt";

export interface AskDeps {
  store: VectorStore;
  embedder: EmbeddingProvider;
  llm: ChatProvider;
  now?: () => number;
}

export interface AskInput {
  ownerEmail: string;
  question: string;
  k?: number;
  documentIds?: string[];
}

export interface AskResult {
  answer: string;
  citations: Citation[];
  invalidCitations: number[];
  sources: ScoredChunk[];
  model: string;
  embeddingModel: string;
  latencyMs: number;
  retrievalMs: number;
  llmMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  costSource: string | null;
  /** La respuesta quedó cortada por el límite de tokens del modelo. */
  truncated: boolean;
}

export const NO_DOCUMENTS_ANSWER = "Todavía no hay documentos para consultar. Subí un PDF o un texto primero.";
export const NO_MATCHING_DOCUMENTS_ANSWER =
  "No se encontraron fragmentos en los documentos seleccionados. Probá seleccionando otros documentos o buscá en toda tu biblioteca.";

/** Recupera los chunks más parecidos a la consulta. */
export async function retrieve(
  deps: Pick<AskDeps, "store" | "embedder">,
  input: AskInput,
): Promise<{ chunks: ScoredChunk[]; embeddingCostUsd: number | null }> {
  const { vectors, costUsd } = await deps.embedder.embed([input.question]);
  const chunks = await deps.store.search(input.ownerEmail, vectors[0], {
    k: input.k ?? 4,
    documentIds: input.documentIds,
  });
  return { chunks, embeddingCostUsd: costUsd };
}

/** Pipeline RAG completo: embedding → búsqueda → prompt → LLM → citas, con métricas. */
export async function askQuestion(deps: AskDeps, input: AskInput): Promise<AskResult> {
  const now = deps.now ?? (() => performance.now());
  const t0 = now();
  const { chunks, embeddingCostUsd } = await retrieve(deps, input);
  const t1 = now();

  if (chunks.length === 0) {
    return {
      answer: input.documentIds?.length ? NO_MATCHING_DOCUMENTS_ANSWER : NO_DOCUMENTS_ANSWER,
      citations: [],
      invalidCitations: [],
      sources: [],
      model: deps.llm.model,
      embeddingModel: deps.embedder.model,
      latencyMs: Math.round(t1 - t0),
      retrievalMs: Math.round(t1 - t0),
      llmMs: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: embeddingCostUsd,
      costSource: embeddingCostUsd === null ? null : "provider",
      truncated: false,
    };
  }

  const messages = buildAnswerPrompt(
    input.question,
    chunks.map((c, i) => ({ n: i + 1, title: c.documentTitle, page: c.page, text: c.content })),
  );
  const completion = await deps.llm.chat(messages);
  const t2 = now();
  const { citations, invalid } = resolveCitations(completion.text, chunks);
  const answer = invalid.length > 0 ? stripInvalidCitations(completion.text, chunks.length) : completion.text.trim();

  // El costo total solo se informa si se conocen todas sus partes.
  const costUsd =
    completion.costUsd === null || embeddingCostUsd === null ? null : completion.costUsd + embeddingCostUsd;

  return {
    answer,
    citations,
    invalidCitations: invalid,
    sources: chunks,
    model: completion.model,
    embeddingModel: deps.embedder.model,
    latencyMs: Math.round(t2 - t0),
    retrievalMs: Math.round(t1 - t0),
    llmMs: Math.round(t2 - t1),
    inputTokens: completion.inputTokens,
    outputTokens: completion.outputTokens,
    costUsd,
    costSource: costUsd === null ? null : completion.costSource,
    truncated: completion.truncated ?? false,
  };
}
