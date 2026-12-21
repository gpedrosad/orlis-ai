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

/** Cliente del microservicio Python (services/extractor): extrae texto de PDFs y lo trocea. */
export async function extractWithService(
  file: { data: Uint8Array; filename: string; mimeType: string },
  cfg: { url: string; apiKey?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<ExtractResult> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(file.data)], { type: file.mimeType }), file.filename);
  const res = await fetchImpl(`${cfg.url.replace(/\/$/, "")}/extract`, {
    method: "POST",
    body: form,
    headers: cfg.apiKey ? { "x-api-key": cfg.apiKey } : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`El extractor respondió ${res.status}: ${detail.slice(0, 200)}`);
  }
  const json = (await res.json()) as ExtractorResponse;
  return {
    pages: json.pages,
    charCount: json.char_count,
    chunks: json.chunks.map((c) => ({ index: c.index, text: c.text, page: c.page })),
  };
}
