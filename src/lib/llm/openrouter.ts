import { ProviderError } from "@/lib/errors";
import { postOpenRouter } from "@/lib/openrouter-http";
import { costFromPricing } from "./cost";
import type { ChatMessage, ChatProvider, ChatResult } from "./types";

/**
 * Los modelos con razonamiento (el default lo trae activado) descuentan esos tokens
 * de `max_tokens`: el límite tiene que cubrir razonamiento + respuesta visible.
 */
export const DEFAULT_MAX_TOKENS = 2000;

interface Options {
  apiKey: string;
  model: string;
  baseUrl?: string;
  priceInputPerMTok?: number | null;
  priceOutputPerMTok?: number | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface CompletionResponse {
  model?: string;
  choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
}

/** Cliente mínimo de chat completions de OpenRouter (API compatible con OpenAI). */
export class OpenRouterChatProvider implements ChatProvider {
  readonly id = "openrouter";
  readonly model: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly opts: Options) {
    this.model = opts.model;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  async chat(messages: ChatMessage[], o: { maxTokens?: number; temperature?: number } = {}): Promise<ChatResult> {
    const json = await postOpenRouter<CompletionResponse>({
      url: `${this.opts.baseUrl ?? "https://openrouter.ai/api/v1"}/chat/completions`,
      apiKey: this.opts.apiKey,
      fetchImpl: this.fetchImpl,
      timeoutMs: this.opts.timeoutMs ?? 60_000,
      errorLabel: "Error de OpenRouter",
      body: {
        model: this.model,
        messages,
        temperature: o.temperature ?? 0.1,
        max_tokens: o.maxTokens ?? DEFAULT_MAX_TOKENS,
        // Pide a OpenRouter que informe el costo real de la llamada en `usage.cost`.
        usage: { include: true },
      },
    });
    const choice = json.choices?.[0];
    const text = choice?.message?.content ?? "";
    const truncated = choice?.finish_reason === "length";
    if (text.trim().length === 0) {
      const reason = truncated ? " (agotó el límite de tokens antes de responder)" : "";
      throw new ProviderError(`Error de OpenRouter: el modelo devolvió una respuesta vacía${reason}`, {
        provider: "openrouter",
        status: 502,
      });
    }
    const inputTokens = json.usage?.prompt_tokens ?? null;
    const outputTokens = json.usage?.completion_tokens ?? null;

    let costUsd: number | null = null;
    let costSource: ChatResult["costSource"] = null;
    if (typeof json.usage?.cost === "number") {
      costUsd = json.usage.cost;
      costSource = "provider";
    } else {
      costUsd = costFromPricing(
        inputTokens,
        outputTokens,
        this.opts.priceInputPerMTok ?? null,
        this.opts.priceOutputPerMTok ?? null,
      );
      costSource = costUsd === null ? null : "env-pricing";
    }
    return { text, model: json.model ?? this.model, inputTokens, outputTokens, costUsd, costSource, truncated };
  }
}
