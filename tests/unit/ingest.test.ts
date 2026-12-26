import { describe, expect, it } from "vitest";
import { ExtractorUnavailableError, IngestError } from "@/lib/errors";
import { HashEmbeddingProvider } from "@/lib/embeddings";
import { extractWithService } from "@/lib/ingest/extractor-client";
import { ingestDocument } from "@/lib/ingest/ingest";
import { MAX_UPLOAD_BYTES, validateUploadFile } from "@/lib/ingest/validation";
import type { NewDocument } from "@/lib/store/types";

describe("validación de archivos subidos", () => {
  it("acepta PDF, txt y md válidos (incluso sin MIME del navegador)", () => {
    expect(validateUploadFile({ name: "manual.pdf", type: "application/pdf", size: 1024 })).toBeNull();
    expect(validateUploadFile({ name: "notas.md", type: "", size: 256 })).toBeNull();
    expect(validateUploadFile({ name: "guia.txt", type: "application/octet-stream", size: 512 })).toBeNull();
  });

  it("rechaza archivos vacíos, mayores a 15 MB o de formato no soportado", () => {
    expect(validateUploadFile({ name: "vacio.txt", type: "text/plain", size: 0 })).toMatch(/vacío/i);
    expect(validateUploadFile({ name: "enorme.pdf", type: "application/pdf", size: MAX_UPLOAD_BYTES + 1 })).toMatch(
      /15 MB/,
    );
    expect(validateUploadFile({ name: "foto.png", type: "image/png", size: 500 })).toMatch(/Formato no admitido/);
  });
});

describe("cliente del extractor Python", () => {
  const sampleFile = { data: new Uint8Array([1, 2, 3]), filename: "doc.pdf", mimeType: "application/pdf" };

  it("propaga errores 4xx del extractor como IngestError con el detalle en español", async () => {
    const fetch422 = (async () =>
      Response.json({ detail: "El PDF está cifrado" }, { status: 422 })) as typeof fetch;

    await expect(extractWithService(sampleFile, { url: "http://extractor:8000" }, fetch422)).rejects.toThrow(
      IngestError,
    );
    await expect(extractWithService(sampleFile, { url: "http://extractor:8000" }, fetch422)).rejects.toThrow(
      "El PDF está cifrado",
    );
  });

  it("envuelve fallos 5xx, 401 o de red como ExtractorUnavailableError", async () => {
    const fetch500 = (async () => new Response("Internal error", { status: 500 })) as typeof fetch;
    await expect(extractWithService(sampleFile, { url: "http://extractor:8000" }, fetch500)).rejects.toBeInstanceOf(
      ExtractorUnavailableError,
    );

    const fetchNetworkErr = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    await expect(
      extractWithService(sampleFile, { url: "http://extractor:8000" }, fetchNetworkErr),
    ).rejects.toBeInstanceOf(ExtractorUnavailableError);
  });
});

describe("texto guardado al ingerir", () => {
  async function ingest(data: Uint8Array, title = "Nota") {
    const saved: NewDocument[] = [];
    await ingestDocument(
      {
        embedder: new HashEmbeddingProvider(16),
        store: {
          addDocument: async (doc) => {
            saved.push(doc);
            return { documentId: "d", chunkCount: doc.chunks.length };
          },
          search: async () => [],
        },
      },
      { ownerEmail: "ana@example.com", title, source: "upload", filename: "nota.txt", mimeType: "text/plain", data },
    );
    return saved[0];
  }

  it("quita el carácter NUL, que Postgres rechaza en columnas de texto", async () => {
    const doc = await ingest(new TextEncoder().encode("Garantía\0 de 24 meses."), "No\0ta");
    expect(doc.title).toBe("Nota");
    expect(doc.chunks[0].content).toBe("Garantía de 24 meses.");
    await expect(ingest(new Uint8Array([0, 0]))).rejects.toBeInstanceOf(IngestError);
  });

  it("conserva acentos y comillas de archivos de Windows (1252 y UTF-16) y de UTF-8 con BOM", async () => {
    const text = "Año “2026”";
    const cp1252 = new Uint8Array([0x41, 0xf1, 0x6f, 0x20, 0x93, 0x32, 0x30, 0x32, 0x36, 0x94]);
    const utf16 = new Uint8Array(Buffer.from(`\uFEFF${text}`, "utf16le"));
    const utf8 = new TextEncoder().encode(`\uFEFF${text}`);
    for (const data of [cp1252, utf16, utf8]) expect((await ingest(data)).chunks[0].content).toBe(text);
  });
});
