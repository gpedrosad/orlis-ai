import { embeddingConfig } from "@/lib/config";
import { HashEmbeddingProvider } from "./hash";
import { OpenRouterEmbeddingProvider } from "./openrouter";
import type { EmbeddingProvider } from "./types";

export type { EmbeddingProvider, EmbeddingResult } from "./types";
export { HashEmbeddingProvider } from "./hash";
export { OpenRouterEmbeddingProvider } from "./openrouter";

export function createEmbeddingProvider(): EmbeddingProvider {
  const cfg = embeddingConfig();
  if (cfg.provider === "hash") return new HashEmbeddingProvider(cfg.dimensions);
  if (!cfg.apiKey) {
    throw new Error("Falta OPENROUTER_API_KEY (o usá EMBEDDING_PROVIDER=hash para modo local)");
  }
  return new OpenRouterEmbeddingProvider({
    apiKey: cfg.apiKey,
    model: cfg.model,
    dimensions: cfg.dimensions,
    sendDimensions: cfg.dimensionsExplicit,
    baseUrl: cfg.baseUrl,
  });
}
