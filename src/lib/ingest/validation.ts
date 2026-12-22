/**
 * Validación de archivos compartida entre el cliente (UploadForm) y el servidor (ingest).
 * No usa APIs exclusivas de Node para poder importarse en Client Components.
 */

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const TEXT_MIME_TYPES = new Set(["text/plain", "text/markdown", "text/x-markdown"]);
export const PDF_MIME = "application/pdf";

export function normalizeMimeType(mimeType: string, filename: string): string {
  const base = mimeType.split(";")[0].trim().toLowerCase();
  if (base && base !== "application/octet-stream") return base;
  const ext = filename.toLowerCase().split(".").pop();
  if (ext === "pdf") return PDF_MIME;
  if (ext === "md" || ext === "markdown") return "text/markdown";
  if (ext === "txt") return "text/plain";
  return base || "application/octet-stream";
}

export function isSupportedMimeType(mimeType: string): boolean {
  return mimeType === PDF_MIME || TEXT_MIME_TYPES.has(mimeType);
}

/** Devuelve un mensaje de error claro en español si el archivo no es válido, o null si está OK. */
export function validateUploadFile(file: { name: string; type: string; size: number }): string | null {
  if (file.size === 0) {
    return "El archivo está vacío. Elegí un documento con contenido.";
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return "El archivo supera el límite de 15 MB.";
  }
  const mimeType = normalizeMimeType(file.type, file.name);
  if (!isSupportedMimeType(mimeType)) {
    return `Formato no admitido (${file.name}). Subí un archivo .pdf, .txt o .md.`;
  }
  return null;
}
