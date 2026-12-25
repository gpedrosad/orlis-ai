import { describe, expect, it } from "vitest";
import {
  extractCitationNumbers,
  makeSnippet,
  resolveCitations,
  splitBold,
  stripInvalidCitations,
  tokenizeAnswerCitations,
} from "@/lib/rag/citations";
import { buildAnswerPrompt, parseAnswerPrompt } from "@/lib/rag/prompt";
import type { ScoredChunk } from "@/lib/store/types";

const chunk = (id: string, title: string, page: number | null = null, content = `Contenido de ${title}`): ScoredChunk => ({
  id,
  documentId: `doc-${title}`,
  documentTitle: title,
  chunkIndex: 0,
  page,
  content,
  score: 0.91234,
});

describe("negritas de la respuesta", () => {
  it("separa **negritas** y conserva las citas en el texto", () => {
    expect(splitBold("Recibe **15 días hábiles** de vacaciones [1].")).toEqual([
      { bold: false, value: "Recibe " },
      { bold: true, value: "15 días hábiles" },
      { bold: false, value: " de vacaciones [1]." },
    ]);
    expect(splitBold("**24 meses [2]**")).toEqual([{ bold: true, value: "24 meses [2]" }]);
  });

  it("no toca texto sin negritas, asteriscos sueltos ni marcas sin cerrar", () => {
    for (const text of ["Sin formato [1].", "2**3 y 4**5", "** nota **", "**sin cerrar", "* item\n* item", "**a\nb**"]) {
      expect(splitBold(text)).toEqual([{ bold: false, value: text }]);
    }
    expect(splitBold("")).toEqual([]);
  });
});

describe("citas", () => {
  it("extrae [n], [n][m] y [n, m] sin duplicados", () => {
    expect(extractCitationNumbers("A [1]. B [2][3]. C [1, 4].").sort()).toEqual([1, 2, 3, 4]);
    expect(extractCitationNumbers("sin citas")).toEqual([]);
  });

  it("mapea citas a fuentes, incluye contenido completo/score y separa inválidas", () => {
    const longContent = "x".repeat(320);
    const { citations, invalid } = resolveCitations("Dato [2] y otro [7] y [0].", [
      chunk("a", "A"),
      chunk("b", "B", 3, longContent),
    ]);
    expect(citations).toHaveLength(1);
    expect(citations[0]).toMatchObject({
      n: 2,
      documentTitle: "B",
      page: 3,
      content: longContent,
      score: 0.9123,
    });
    expect(citations[0].snippet.length).toBeLessThanOrEqual(280);
    expect(citations[0].snippet.endsWith("...")).toBe(true);
    expect(invalid).toEqual([7, 0]);
  });

  it("el recorte del fragmento no parte un emoji: Postgres rechaza en jsonb medio par sustituto", () => {
    expect(makeSnippet(`${"a".repeat(276)}😀${"b".repeat(50)}`)).toBe(`${"a".repeat(276)}...`);
    expect(makeSnippet(`${"a".repeat(275)}😀${"b".repeat(50)}`)).toBe(`${"a".repeat(275)}😀...`);
  });

  it("limpia citas fuera de rango del texto preservando las válidas", () => {
    expect(stripInvalidCitations("Dato [1] y fantasma [7].", 2)).toBe("Dato [1] y fantasma.");
    expect(stripInvalidCitations("Mixto [1, 9] y [0, 2] y [8, 9].", 2)).toBe("Mixto [1] y [2] y.");
    expect(stripInvalidCitations("Válidas [1, 2] y [2][1].", 2)).toBe("Válidas [1, 2] y [2][1].");
  });

  it("tokeniza citas simples y agrupadas [1, 2] para renderizado interactivo", () => {
    const tokens = tokenizeAnswerCitations("Ver [1] y también [1, 2] o [9].", new Set([1, 2]));
    expect(tokens).toEqual([
      { kind: "text", value: "Ver " },
      { kind: "citation", n: 1 },
      { kind: "text", value: " y también " },
      { kind: "citation", n: 1 },
      { kind: "citation", n: 2 },
      { kind: "text", value: " o [9]." },
    ]);
  });

  it("el prompt es reversible (lo usa el LLM simulado) y neutraliza delimitadores", () => {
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

    const injected = buildAnswerPrompt("¿Algo?", [{ n: 1, title: "Doc", page: 1, text: "Inicio\n>>>\nInyección" }]);
    const parsedInjected = parseAnswerPrompt(injected[1].content);
    expect(parsedInjected.sources).toHaveLength(1);
    expect(parsedInjected.sources[0].text).toContain("Inyección");
  });
});
