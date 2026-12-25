import type { EmbeddingProvider } from "@/lib/embeddings/types";
import { IngestError } from "@/lib/errors";
import { chunkText, type TextChunk } from "@/lib/rag/chunker";
import type { NewDocument, VectorStore } from "@/lib/store/types";
import { decodeText } from "@/lib/text";
import { extractWithService } from "./extractor-client";
import { MAX_UPLOAD_BYTES, normalizeMimeType, PDF_MIME, TEXT_MIME_TYPES } from "./validation";

export { IngestError, MAX_UPLOAD_BYTES, normalizeMimeType, PDF_MIME, TEXT_MIME_TYPES };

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

/** Postgres no admite el carácter NUL en columnas de texto; algunos PDFs lo traen. */
const stripNul = (s: string) => s.replaceAll("\0", "");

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
    const text = decodeText(input.data);
    chunks = chunkText(text);
    charCount = text.length;
  } else {
    throw new IngestError(`Tipo de archivo no soportado: ${mimeType}`);
  }

  chunks = chunks.map((c) => ({ ...c, text: stripNul(c.text) })).filter((c) => c.text.trim().length > 0);
  if (chunks.length === 0) {
    throw new IngestError("No se pudo extraer texto del documento (¿PDF escaneado sin OCR?)");
  }

  const { vectors, costUsd } = await deps.embedder.embed(chunks.map((c) => c.text));
  const saved = await deps.store.addDocument({
    ownerEmail: input.ownerEmail,
    title: stripNul(input.title),
    source: input.source,
    mimeType,
    charCount,
    chunks: chunks.map((c, i) => ({ content: c.text, page: c.page, embedding: vectors[i] })),
  });
  return { ...saved, embeddingCostUsd: costUsd };
}
