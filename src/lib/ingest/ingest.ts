import type { EmbeddingProvider } from "@/lib/embeddings/types";
import { chunkText, type TextChunk } from "@/lib/rag/chunker";
import type { NewDocument, VectorStore } from "@/lib/store/types";
import { extractWithService } from "./extractor-client";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const TEXT_MIME_TYPES = new Set(["text/plain", "text/markdown", "text/x-markdown"]);
export const PDF_MIME = "application/pdf";

export interface IngestInput {
  ownerEmail: string;
  title: string;
  source: NewDocument["source"];
  filename: string;
  mimeType: string;
  data: Uint8Array;
}

export interface IngestDeps {
  store: VectorStore;
  embedder: EmbeddingProvider;
  extractor?: { url: string; apiKey?: string };
  fetchImpl?: typeof fetch;
}

export function normalizeMimeType(mimeType: string, filename: string): string {
  const base = mimeType.split(";")[0].trim().toLowerCase();
  if (base && base !== "application/octet-stream") return base;
  const ext = filename.toLowerCase().split(".").pop();
  if (ext === "pdf") return PDF_MIME;
  if (ext === "md" || ext === "markdown") return "text/markdown";
  if (ext === "txt") return "text/plain";
  return base || "application/octet-stream";
}

/**
 * Ingesta: PDF → microservicio Python (obligatorio); texto → microservicio si
 * está configurado, si no, chunker local en TypeScript. Luego embeddings y guardado.
 */
export async function ingestDocument(deps: IngestDeps, input: IngestInput) {
  const mimeType = normalizeMimeType(input.mimeType, input.filename);
  if (input.data.byteLength === 0) throw new IngestError("El archivo está vacío");
  if (input.data.byteLength > MAX_UPLOAD_BYTES) throw new IngestError("El archivo supera los 15 MB");

  let chunks: TextChunk[];
  let charCount: number;
  if (mimeType === PDF_MIME || deps.extractor) {
    if (mimeType !== PDF_MIME && !TEXT_MIME_TYPES.has(mimeType)) {
      throw new IngestError(`Tipo de archivo no soportado: ${mimeType}`);
    }
    if (!deps.extractor) {
      throw new IngestError("Para procesar PDFs hace falta el servicio extractor (EXTRACTOR_URL)");
    }
    const r = await extractWithService(
      { data: input.data, filename: input.filename, mimeType },
      deps.extractor,
      deps.fetchImpl,
    );
    chunks = r.chunks;
    charCount = r.charCount;
  } else if (TEXT_MIME_TYPES.has(mimeType)) {
    const text = new TextDecoder("utf-8").decode(input.data);
    chunks = chunkText(text);
    charCount = text.length;
  } else {
    throw new IngestError(`Tipo de archivo no soportado: ${mimeType}`);
  }

  chunks = chunks.filter((c) => c.text.trim().length > 0);
  if (chunks.length === 0) {
    throw new IngestError("No se pudo extraer texto del documento (¿PDF escaneado sin OCR?)");
  }

  const { vectors, costUsd } = await deps.embedder.embed(chunks.map((c) => c.text));
  const saved = await deps.store.addDocument({
    ownerEmail: input.ownerEmail,
    title: input.title,
    source: input.source,
    mimeType,
    charCount,
    chunks: chunks.map((c, i) => ({ content: c.text, page: c.page, embedding: vectors[i] })),
  });
  return { ...saved, embeddingCostUsd: costUsd };
}

/** Error de entrada del usuario (se responde 400, no 500). */
export class IngestError extends Error {}
