import { parseAnswerPrompt } from "@/lib/rag/prompt";
import { contentTokens, splitSentences } from "@/lib/text";
import type { ChatMessage, ChatProvider, ChatResult } from "./types";

export const MOCK_NO_ANSWER = "No encontré información suficiente en los documentos para responder.";

/**
 * LLM simulado y determinístico, sin red ni API key. "Lee" el prompt que arma
 * Orlis (fuentes numeradas + pregunta) y responde con la oración de las fuentes
 * que más palabras comparte con la pregunta, citándola como [n].
 * Se usa en CI, tests y evals en modo simulado.
 */
export class MockChatProvider implements ChatProvider {
  readonly id = "mock";
  readonly model = "mock-extractive";

  async chat(messages: ChatMessage[]): Promise<ChatResult> {
    const user = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const { question, sources } = parseAnswerPrompt(user);
    const qTokens = new Set(contentTokens(question));

    let best: { sentence: string; n: number; score: number } | null = null;
    for (const src of sources) {
      for (const sentence of splitSentences(src.text)) {
        const sTokens = new Set(contentTokens(sentence));
        let score = 0;
        for (const t of qTokens) if (sTokens.has(t)) score++;
        if (score > 0 && (best === null || score > best.score)) best = { sentence, n: src.n, score };
      }
    }
    const text = best ? `${best.sentence} [${best.n}]` : MOCK_NO_ANSWER;
    const approxTokens = (s: string) => Math.ceil(s.length / 4);
    return {
      text,
      model: this.model,
      // Estimación (chars/4): el modo simulado no tiene tokenizer real.
      inputTokens: messages.reduce((acc, m) => acc + approxTokens(m.content), 0),
      outputTokens: approxTokens(text),
      costUsd: 0,
      costSource: "mock",
    };
  }
}
