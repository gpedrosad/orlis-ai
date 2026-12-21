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
}

export interface ChatProvider {
  readonly id: string;
  readonly model: string;
  chat(messages: ChatMessage[], opts?: { maxTokens?: number; temperature?: number }): Promise<ChatResult>;
}
