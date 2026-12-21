import { describe, expect, it } from "vitest";
import { extractCitationNumbers, resolveCitations } from "@/lib/rag/citations";
import { buildAnswerPrompt, parseAnswerPrompt } from "@/lib/rag/prompt";
import type { ScoredChunk } from "@/lib/store/types";

const chunk = (id: string, title: string, page: number | null = null): ScoredChunk => ({
  id,
  documentId: `doc-${title}`,
  documentTitle: title,
  chunkIndex: 0,
  page,
  content: `Contenido de ${title}`,
  score: 0.9,
});

describe("citas", () => {
  it("extrae [n], [n][m] y [n, m] sin duplicados", () => {
    expect(extractCitationNumbers("A [1]. B [2][3]. C [1, 4].").sort()).toEqual([1, 2, 3, 4]);
    expect(extractCitationNumbers("sin citas")).toEqual([]);
  });

  it("mapea citas a fuentes y separa las inválidas", () => {
    const { citations, invalid } = resolveCitations("Dato [2] y otro [7].", [chunk("a", "A"), chunk("b", "B", 3)]);
    expect(citations).toHaveLength(1);
    expect(citations[0]).toMatchObject({ n: 2, documentTitle: "B", page: 3 });
    expect(invalid).toEqual([7]);
  });

  it("el prompt es reversible (lo usa el LLM simulado)", () => {
    const messages = buildAnswerPrompt("¿Qué dice?", [
      { n: 1, title: "Manual", page: 2, text: "Primera fuente." },
      { n: 2, title: "Guía", page: null, text: "Segunda fuente.\nCon dos líneas." },
    ]);
    expect(messages[0].role).toBe("system");
    const parsed = parseAnswerPrompt(messages[1].content);
    expect(parsed.question).toBe("¿Qué dice?");
    expect(parsed.sources).toEqual([
      { n: 1, title: "Manual", page: 2, text: "Primera fuente." },
      { n: 2, title: "Guía", page: null, text: "Segunda fuente.\nCon dos líneas." },
    ]);
  });
});
