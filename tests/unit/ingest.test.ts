import { describe, expect, it } from "vitest";
import { ExtractorUnavailableError, IngestError } from "@/lib/errors";
import { extractWithService } from "@/lib/ingest/extractor-client";
import { MAX_UPLOAD_BYTES, validateUploadFile } from "@/lib/ingest/validation";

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
