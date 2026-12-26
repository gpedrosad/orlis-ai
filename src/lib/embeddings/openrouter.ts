import { ProviderError } from "@/lib/errors";
import { postOpenRouter } from "@/lib/openrouter-http";
import type { EmbeddingProvider, EmbeddingResult } from "./types";

interface Options {
  apiKey: string;
  model: string;
  dimensions: number;
  /** Si es true, se envía `dimensions` a la API (modelos que permiten reducirla). */
  sendDimensions?: boolean;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  batchSize?: number;
  timeoutMs?: number;
}

interface EmbeddingsResponse {
  data?: { embedding: number[]; index: number }[];
  usage?: { prompt_tokens?: number; total_tokens?: number; cost?: number };
}

/** Embeddings vía la API compatible con OpenAI de OpenRouter (`POST /embeddings`). */
export class OpenRouterEmbeddingProvider implements EmbeddingProvider {
  readonly id = "openrouter";
  readonly model: string;
  readonly dimensions: number;
  private readonly opts: Required<Omit<Options, "fetchImpl">> & { fetchImpl: typeof fetch };

  constructor(opts: Options) {
    this.model = opts.model;
    this.dimensions = opts.dimensions;
    this.opts = {
      baseUrl: "https://openrouter.ai/api/v1",
      sendDimensions: false,
      batchSize: 64,
      timeoutMs: 60_000,
      ...opts,
      fetchImpl: opts.fetchImpl ?? fetch,
    };
  }

  async embed(texts: string[]): Promise<EmbeddingResult> {
    const vectors: number[][] = [];
    let cost: number | null = 0;
    let tokens: number | null = 0;
    for (let i = 0; i < texts.length; i += this.opts.batchSize) {
      const batch = texts.slice(i, i + this.opts.batchSize);
      const body: Record<string, unknown> = { model: this.model, input: batch };
      if (this.opts.sendDimensions) body.dimensions = this.dimensions;
      const json = await postOpenRouter<EmbeddingsResponse>({
        url: `${this.opts.baseUrl}/embeddings`,
        apiKey: this.opts.apiKey,
        fetchImpl: this.opts.fetchImpl,
        timeoutMs: this.opts.timeoutMs,
        errorLabel: "Error de embeddings",
        body,
      });
      if (!json.data) {
        throw new ProviderError("Error de embeddings: respuesta inválida", { provider: "openrouter", status: 502 });
      }
      if (json.data.length !== batch.length) {
        throw new ProviderError(
          `El proveedor de embeddings devolvió ${json.data.length} vectores para ${batch.length} textos`,
          { provider: "openrouter", status: 502 },
        );
      }
      const sorted = [...json.data].sort((a, b) => a.index - b.index);
      for (const d of sorted) {
        if (d.embedding.length !== this.dimensions) {
          throw new ProviderError(
            `El modelo ${this.model} devolvió ${d.embedding.length} dimensiones; se esperaban ${this.dimensions} (EMBEDDING_DIMENSIONS)`,
            { provider: "openrouter", status: 502 },
          );
        }
        vectors.push(d.embedding);
      }
      cost = cost !== null && typeof json.usage?.cost === "number" ? cost + json.usage.cost : null;
      const t = json.usage?.prompt_tokens ?? json.usage?.total_tokens;
      tokens = tokens !== null && typeof t === "number" ? tokens + t : null;
    }
    return { vectors, costUsd: cost, inputTokens: tokens };
  }
}
