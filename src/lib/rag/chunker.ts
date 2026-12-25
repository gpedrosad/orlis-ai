import { safeCutIndex, splitSentences } from "@/lib/text";

export interface ChunkOptions {
  /** Tamaño máximo aproximado de cada chunk, en caracteres. */
  maxChars?: number;
  /** Solapamiento aproximado entre chunks consecutivos, en caracteres. */
  overlapChars?: number;
}

export interface TextChunk {
  index: number;
  text: string;
  page: number | null;
}

/**
 * Troceo que respeta párrafos y oraciones: acumula oraciones hasta `maxChars`
 * y arrastra las últimas oraciones como solapamiento. Una oración más larga que
 * `maxChars` se corta por caracteres. Mismo algoritmo que el servicio Python
 * (services/extractor/app/chunking.py), usado cuando no hay extractor.
 */
export function chunkText(text: string, opts: ChunkOptions = {}, page: number | null = null): TextChunk[] {
  const maxChars = opts.maxChars ?? 800;
  const overlapChars = Math.min(opts.overlapChars ?? 120, Math.floor(maxChars / 2));

  const units: string[] = [];
  for (const para of text.split(/\n\s*\n/)) {
    for (const s of splitSentences(para)) {
      if (s.length <= maxChars) units.push(s);
      else {
        for (let i = 0, end: number; i < s.length; i = end) {
          end = Math.max(safeCutIndex(s, i + maxChars), i + 1);
          units.push(s.slice(i, end));
        }
      }
    }
  }

  const chunks: TextChunk[] = [];
  let current: string[] = [];
  let len = 0;
  const flush = () => {
    if (current.length) chunks.push({ index: chunks.length, text: current.join("\n"), page });
  };

  for (const u of units) {
    if (len > 0 && len + 1 + u.length > maxChars) {
      flush();
      // Solapamiento: conservar oraciones finales hasta overlapChars.
      const carry: string[] = [];
      let carryLen = 0;
      for (let i = current.length - 1; i >= 0; i--) {
        if (carryLen + current[i].length > overlapChars) break;
        carry.unshift(current[i]);
        carryLen += current[i].length + 1;
      }
      current = carry;
      len = carryLen;
    }
    current.push(u);
    len += (len > 0 ? 1 : 0) + u.length;
  }
  flush();
  return chunks;
}
