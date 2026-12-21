import { llmConfig } from "@/lib/config";
import { MockChatProvider } from "./mock";
import { OpenRouterChatProvider } from "./openrouter";
import type { ChatProvider } from "./types";

export type { ChatMessage, ChatProvider, ChatResult } from "./types";
export { MockChatProvider, MOCK_NO_ANSWER } from "./mock";
export { OpenRouterChatProvider } from "./openrouter";

export function createChatProvider(): ChatProvider {
  const cfg = llmConfig();
  if (cfg.provider === "mock") return new MockChatProvider();
  if (!cfg.apiKey) {
    throw new Error("Falta OPENROUTER_API_KEY (o usá LLM_PROVIDER=mock para modo simulado)");
  }
  return new OpenRouterChatProvider({
    apiKey: cfg.apiKey,
    model: cfg.model,
    baseUrl: cfg.baseUrl,
    priceInputPerMTok: cfg.priceInputPerMTok,
    priceOutputPerMTok: cfg.priceOutputPerMTok,
  });
}
