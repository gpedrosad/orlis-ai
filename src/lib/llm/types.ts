export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatResult {
  text: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  /** Costo en USD. `null` si el proveedor no lo informa y no hay precios configurados. */
  costUsd: number | null;
  costSource: "provider" | "env-pricing" | "mock" | null;
  /** `true` si el proveedor cortó la respuesta por el límite de tokens. */
  truncated?: boolean;
}

export interface ChatProvider {
  readonly id: string;
  readonly model: string;
  chat(messages: ChatMessage[], opts?: { maxTokens?: number; temperature?: number }): Promise<ChatResult>;
}
