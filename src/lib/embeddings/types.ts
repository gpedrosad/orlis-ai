export interface EmbeddingResult {
  vectors: number[][];
  /** Costo informado por el proveedor (USD). `null` si no se conoce: nunca se inventa. */
  costUsd: number | null;
  inputTokens: number | null;
}

/** Interfaz intercambiable: OpenRouter en producción, hashing local en CI/evals. */
export interface EmbeddingProvider {
  readonly id: string;
  readonly model: string;
  readonly dimensions: number;
  embed(texts: string[]): Promise<EmbeddingResult>;
}
