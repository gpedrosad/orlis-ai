import { describe, expect, it } from "vitest";
import { chunkText } from "@/lib/rag/chunker";

describe("chunkText", () => {
  it("devuelve un solo chunk para textos cortos", () => {
    const chunks = chunkText("Hola mundo. Esto es Orlis.");
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({ index: 0, page: null });
  });

  it("separa encabezados markdown y respeta el máximo de caracteres", () => {
    const sentences = Array.from({ length: 40 }, (_, i) => `Oración número ${i} con algo de texto de relleno.`);
    const chunks = chunkText(`# Título\n\n${sentences.join(" ")}`, { maxChars: 200, overlapChars: 60 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(200);
    expect(chunks[0].text.split("\n")[0]).toBe("# Título");
    expect(chunks.map((c) => c.index)).toEqual(chunks.map((_, i) => i));
  });

  it("solapa la última oración de un chunk con el siguiente", () => {
    const sentences = Array.from({ length: 20 }, (_, i) => `Frase ${i} del documento de prueba.`);
    const chunks = chunkText(sentences.join(" "), { maxChars: 150, overlapChars: 50 });
    const lastOfFirst = chunks[0].text.split("\n").at(-1)!;
    expect(chunks[1].text.startsWith(lastOfFirst)).toBe(true);
  });

  it("corta oraciones más largas que el máximo", () => {
    const chunks = chunkText("x".repeat(1000), { maxChars: 300, overlapChars: 0 });
    expect(chunks.map((c) => c.text.length)).toEqual([300, 300, 300, 100]);
  });

  it("al cortar una oración larga no parte emojis ni pierde texto", () => {
    const text = `${"x".repeat(299)}😀${"y".repeat(299)}😀`;
    const chunks = chunkText(text, { maxChars: 300, overlapChars: 0 });
    expect(chunks.map((c) => c.text.length)).toEqual([299, 300, 3]);
    expect(chunks.map((c) => c.text).join("")).toBe(text);
  });
});
