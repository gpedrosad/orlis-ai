import type { ScoredChunk } from "@/lib/store/types";
import { safeCutIndex } from "@/lib/text";

export interface Citation {
  n: number;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  page: number | null;
  snippet: string;
  content: string;
  score: number;
}

export type AnswerToken = { kind: "text"; value: string } | { kind: "citation"; n: number };

const CITATION_BRACKET_RE = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

export function makeSnippet(content: string, maxLen = 280): string {
  const normalized = content.trim();
  return normalized.length > maxLen ? `${normalized.slice(0, safeCutIndex(normalized, maxLen - 3))}...` : normalized;
}

/** Números de cita `[n]` (también `[1, 2]` o `[1][2]`) presentes en el texto, sin repetir. */
export function extractCitationNumbers(text: string): number[] {
  const found = new Set<number>();
  for (const m of text.matchAll(CITATION_BRACKET_RE)) {
    for (const part of m[1].split(",")) found.add(Number(part.trim()));
  }
  return [...found];
}

/**
 * Elimina del texto las citas a números fuera de rango (`< 1` o `> maxSource`)
 * para que nunca aparezcan referencias fantasma como `[9]` en la UI.
 * En grupos mixtos como `[1, 9]`, conserva solo las válidas (`[1]`).
 */
export function stripInvalidCitations(text: string, maxSource: number): string {
  const replaced = text.replace(CITATION_BRACKET_RE, (_full, group: string) => {
    const valid: number[] = [];
    for (const part of group.split(",")) {
      const n = Number(part.trim());
      if (n >= 1 && n <= maxSource && !valid.includes(n)) valid.push(n);
    }
    return valid.length > 0 ? `[${valid.join(", ")}]` : "";
  });

  // Limpia espacios redundantes que pudieron quedar al quitar una cita inválida.
  return replaced
    .replace(/[ \t]+([.,;:!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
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
      snippet: makeSnippet(chunk.content),
      content: chunk.content.trim(),
      score: Number(chunk.score.toFixed(4)),
    });
  }
  citations.sort((a, b) => a.n - b.n);
  return { citations, invalid };
}

/**
 * Tokeniza la respuesta en fragmentos de texto y citas interactivas (`[1]`, `[1, 2]`, `[1][2]`).
 * Solo convierte en token `citation` los números presentes en `validNums`.
 */
export function tokenizeAnswerCitations(text: string, validNums: ReadonlySet<number>): AnswerToken[] {
  if (validNums.size === 0) return [{ kind: "text", value: text }];

  const tokens: AnswerToken[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(CITATION_BRACKET_RE)) {
    const index = match.index ?? 0;
    const nums = match[1].split(",").map((p) => Number(p.trim()));
    const validInGroup = nums.filter((n) => validNums.has(n));

    if (validInGroup.length === 0) continue;

    if (index > lastIndex) {
      tokens.push({ kind: "text", value: text.slice(lastIndex, index) });
    }
    for (const n of validInGroup) {
      tokens.push({ kind: "citation", n });
    }
    lastIndex = index + match[0].length;
  }

  if (lastIndex < text.length) {
    tokens.push({ kind: "text", value: text.slice(lastIndex) });
  }

  return tokens;
}

export interface BoldSegment {
  bold: boolean;
  value: string;
}

/** `**texto**` en una misma línea; ignora asteriscos pegados a palabras o números (`2**3`). */
const BOLD_RE = /(?<![\p{L}\p{N}*])\*\*(?![\s*])([^\n*]*[^\s*])\*\*(?![\p{L}\p{N}*])/gu;

/** Separa las negritas markdown que suelen agregar los modelos. El resto queda como texto plano. */
export function splitBold(text: string): BoldSegment[] {
  const segments: BoldSegment[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(BOLD_RE)) {
    if (match.index > lastIndex) segments.push({ bold: false, value: text.slice(lastIndex, match.index) });
    segments.push({ bold: true, value: match[1] });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) segments.push({ bold: false, value: text.slice(lastIndex) });
  return segments;
}
