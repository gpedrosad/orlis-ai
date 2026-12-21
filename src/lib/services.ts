import { extractorConfig, ragConfig } from "@/lib/config";
import { getPool } from "@/lib/db";
import { createEmbeddingProvider } from "@/lib/embeddings";
import { ingestDocument, type IngestInput } from "@/lib/ingest/ingest";
import { createChatProvider } from "@/lib/llm";
import { askQuestion, type AskInput } from "@/lib/rag/answer";
import { PgVectorStore } from "@/lib/store/pgvector";

/** Wiring de producción: Postgres + pgvector, embeddings y LLM según el entorno. */
export function appStore() {
  return new PgVectorStore(getPool());
}

export function ingestWithEnv(input: IngestInput) {
  const ex = extractorConfig();
  return ingestDocument(
    {
      store: appStore(),
      embedder: createEmbeddingProvider(),
      extractor: ex.url ? { url: ex.url, apiKey: ex.apiKey } : undefined,
    },
    input,
  );
}

export function askWithEnv(input: Omit<AskInput, "k">) {
  return askQuestion(
    { store: appStore(), embedder: createEmbeddingProvider(), llm: createChatProvider() },
    { ...input, k: ragConfig().topK },
  );
}
