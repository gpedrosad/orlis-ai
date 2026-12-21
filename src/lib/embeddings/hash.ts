import { contentTokens } from "@/lib/text";
import type { EmbeddingProvider, EmbeddingResult } from "./types";

/** FNV-1a de 32 bits. */
function fnv1a(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Embedding local "bag of words" por hashing (feature hashing) de unigramas y
 * bigramas. No entiende semántica, pero es determinístico, gratis y sin red:
 * sirve para tests, CI y evals en modo simulado. No usar en producción.
 */
export class HashEmbeddingProvider implements EmbeddingProvider {
  readonly id = "hash";
  readonly model = "local-hash-bow";
  constructor(readonly dimensions: number = 1536) {}

  embedOne(text: string): number[] {
    const v = new Array<number>(this.dimensions).fill(0);
    const tokens = contentTokens(text);
    const features = [...tokens];
    for (let i = 0; i + 1 < tokens.length; i++) features.push(`${tokens[i]}_${tokens[i + 1]}`);
    for (const f of features) {
      const h = fnv1a(f);
      const idx = h % this.dimensions;
      const sign = (h >>> 31) & 1 ? -1 : 1;
      const weight = f.includes("_") ? 0.5 : 1;
      v[idx] += sign * weight;
    }
    const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    return norm === 0 ? v : v.map((x) => x / norm);
  }

  async embed(texts: string[]): Promise<EmbeddingResult> {
    return { vectors: texts.map((t) => this.embedOne(t)), costUsd: 0, inputTokens: null };
  }
}
