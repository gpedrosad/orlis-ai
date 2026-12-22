import { ExtractorUnavailableError, IngestError } from "@/lib/errors";
import type { TextChunk } from "@/lib/rag/chunker";

export interface ExtractResult {
  pages: number;
  charCount: number;
  chunks: TextChunk[];
}

interface ExtractorResponse {
  pages: number;
  char_count: number;
  chunks: { index: number; text: string; page: number | null }[];
}

const USER_ERROR_STATUSES = new Set([400, 413, 415, 422]);

async function readErrorDetail(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  if (!text) return "";
  try {
    const parsed = JSON.parse(text) as { detail?: unknown };
    if (typeof parsed.detail === "string" && parsed.detail.trim()) return parsed.detail.trim();
  } catch {
    // No es JSON: usar texto plano acotado.
  }
  return text.slice(0, 200);
}

/** Cliente del microservicio Python (services/extractor): extrae texto de PDFs y lo trocea. */
export async function extractWithService(
  file: { data: Uint8Array; filename: string; mimeType: string },
  cfg: { url: string; apiKey?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<ExtractResult> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(file.data)], { type: file.mimeType }), file.filename);
  let res: Response;
  try {
    res = await fetchImpl(`${cfg.url.replace(/\/$/, "")}/extract`, {
      method: "POST",
      body: form,
      headers: cfg.apiKey ? { "x-api-key": cfg.apiKey } : undefined,
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new ExtractorUnavailableError(`No se pudo contactar al extractor: ${reason}`);
  }
  if (!res.ok) {
    const detail = await readErrorDetail(res);
    if (USER_ERROR_STATUSES.has(res.status)) {
      throw new IngestError(detail || `El archivo no pudo procesarse (código ${res.status})`);
    }
    throw new ExtractorUnavailableError(
      `El extractor respondió ${res.status}${detail ? `: ${detail}` : ""}`,
      res.status,
    );
  }
  const json = (await res.json()) as ExtractorResponse;
  return {
    pages: json.pages,
    charCount: json.char_count,
    chunks: json.chunks.map((c) => ({ index: c.index, text: c.text, page: c.page })),
  };
}
