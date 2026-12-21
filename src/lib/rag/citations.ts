import type { ScoredChunk } from "@/lib/store/types";

export interface Citation {
  n: number;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  page: number | null;
  snippet: string;
}

/** Números de cita `[n]` (también `[1, 2]` o `[1][2]`) presentes en el texto, sin repetir. */
export function extractCitationNumbers(text: string): number[] {
  const found = new Set<number>();
  for (const m of text.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)) {
    for (const part of m[1].split(",")) found.add(Number(part.trim()));
  }
  return [...found];
}

/**
 * Mapea las citas del texto a los chunks usados como fuentes. Las citas a
 * números inexistentes se descartan y se reportan como inválidas.
 */
export function resolveCitations(
  text: string,
  sources: ScoredChunk[],
): { citations: Citation[]; invalid: number[] } {
  const citations: Citation[] = [];
  const invalid: number[] = [];
  for (const n of extractCitationNumbers(text)) {
    const chunk = sources[n - 1];
    if (!chunk) {
      invalid.push(n);
      continue;
    }
    citations.push({
      n,
      documentId: chunk.documentId,
      documentTitle: chunk.documentTitle,
      chunkIndex: chunk.chunkIndex,
      page: chunk.page,
      snippet: chunk.content.length > 280 ? `${chunk.content.slice(0, 277)}...` : chunk.content,
    });
  }
  citations.sort((a, b) => a.n - b.n);
  return { citations, invalid };
}
