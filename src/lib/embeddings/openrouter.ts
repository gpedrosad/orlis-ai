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
}

interface EmbeddingsResponse {
  data?: { embedding: number[]; index: number }[];
  usage?: { prompt_tokens?: number; total_tokens?: number; cost?: number };
  error?: { message?: string };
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
      const res = await this.opts.fetchImpl(`${this.opts.baseUrl}/embeddings`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.opts.apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "Orlis",
        },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as EmbeddingsResponse;
      if (!res.ok || !json.data) {
        throw new Error(`Error de embeddings (${res.status}): ${json.error?.message ?? "respuesta inválida"}`);
      }
      const sorted = [...json.data].sort((a, b) => a.index - b.index);
      for (const d of sorted) {
        if (d.embedding.length !== this.dimensions) {
          throw new Error(
            `El modelo ${this.model} devolvió ${d.embedding.length} dimensiones; se esperaban ${this.dimensions} (EMBEDDING_DIMENSIONS)`,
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
