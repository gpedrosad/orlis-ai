"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { validateUploadFile } from "@/lib/ingest/validation";
import { AlertIcon, CheckCircleIcon, CloseIcon, FileTextIcon, TrashIcon, UploadCloudIcon } from "./Icons";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface UploadStatus {
  kind: "idle" | "busy" | "ok" | "error";
  message?: string;
  sessionExpired?: boolean;
}

export function UploadForm() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<UploadStatus>({ kind: "idle" });

  function clearFile() {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function applySelectedFile(file: File | null) {
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validationError = validateUploadFile(file);
    if (validationError) {
      clearFile();
      setStatus({ kind: "error", message: validationError });
      return;
    }
    setSelectedFile(file);
    if (status.kind !== "idle") setStatus({ kind: "idle" });
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    applySelectedFile(e.target.files?.[0] ?? null);
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (status.kind === "busy") return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const validationError = validateUploadFile(file);
    if (validationError) {
      clearFile();
      setStatus({ kind: "error", message: validationError });
      return;
    }
    setSelectedFile(file);
    if (status.kind !== "idle") setStatus({ kind: "idle" });
    try {
      const dt = new DataTransfer();
      dt.items.add(file);
      if (fileInputRef.current) fileInputRef.current.files = dt.files;
    } catch {
      // Fallback: enviamos `selectedFile` explícitamente en FormData al enviar.
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);
    const currentFile = formData.get("file");
    const fileToSend =
      currentFile instanceof File && currentFile.size > 0
        ? currentFile
        : selectedFile;

    if (!fileToSend) {
      setStatus({ kind: "error", message: "Elegí un archivo .pdf, .txt o .md antes de subir." });
      return;
    }

    const validationError = validateUploadFile(fileToSend);
    if (validationError) {
      setStatus({ kind: "error", message: validationError });
      return;
    }

    formData.set("file", fileToSend);
    setStatus({ kind: "busy" });
    try {
      const res = await fetch("/api/documents", { method: "POST", body: formData });
      const data = (await res.json().catch(() => null)) as { chunkCount?: number; error?: string } | null;

      if (res.status === 401) {
        setStatus({
          kind: "error",
          sessionExpired: true,
          message: "Tu sesión venció o fue cerrada. Volvé a iniciar sesión con Google para subir documentos.",
        });
        return;
      }

      if (res.ok && data) {
        const chunks = data.chunkCount ?? 0;
        setStatus({
          kind: "ok",
          message: `Documento indexado en ${chunks} ${chunks === 1 ? "fragmento" : "fragmentos"}. Ya podés consultarlo desde el chat.`,
        });
        form.reset();
        clearFile();
        router.refresh();
      } else {
        const fallback =
          res.status === 413
            ? "El archivo supera el límite de 15 MB."
            : res.status === 503
              ? "El servicio de procesamiento no está disponible en este momento. Intentá de nuevo más tarde."
              : "No se pudo subir el documento. Verificá el archivo e intentá de nuevo.";
        setStatus({ kind: "error", message: data?.error ?? fallback });
      }
    } catch {
      setStatus({
        kind: "error",
        message: "Error de red al subir el documento. Verificá tu conexión e intentá de nuevo.",
      });
    }
  }

  const busy = status.kind === "busy";

  return (
    <form onSubmit={onSubmit} className="card upload-card" noValidate>
      <div className="upload-card-head">
        <div>
          <h2>Subir documento</h2>
          <p className="muted" style={{ margin: 0 }}>
            Formatos admitidos: <code>.pdf</code>, <code>.txt</code> o <code>.md</code>, hasta 15 MB.
          </p>
        </div>
        <span className="badge neutral">Máx. 15 MB</span>
      </div>

      <div className="upload-grid">
        <div
          className={`dropzone${dragging ? " dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input
            ref={fileInputRef}
            id="doc-file"
            type="file"
            name="file"
            className="dropzone-input"
            accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
            aria-label="Seleccionar archivo PDF, .txt o .md"
            onChange={onFileChange}
            disabled={busy}
          />
          <span className="dropzone-icon">
            <UploadCloudIcon size={20} />
          </span>
          <span className="dropzone-title">
            {dragging ? "Soltá el archivo aquí" : "Arrastrá un archivo o hacé clic para elegir"}
          </span>
          <span className="dropzone-sub">Se trocea y vectoriza automáticamente en pgvector</span>
        </div>

        <div className="upload-controls">
          <div>
            <label htmlFor="doc-title" className="field-label">
              Título (opcional)
            </label>
            <input
              id="doc-title"
              type="text"
              name="title"
              maxLength={200}
              disabled={busy}
              placeholder="Si lo dejás vacío, se usa el nombre del archivo"
              aria-label="Título"
            />
          </div>

          {selectedFile && (
            <div className="selected-file-bar">
              <div className="selected-file-info">
                <FileTextIcon size={16} />
                <span className="selected-file-name" title={selectedFile.name}>
                  {selectedFile.name}
                </span>
                <span className="muted mono">{formatFileSize(selectedFile.size)}</span>
              </div>
              <button
                type="button"
                className="btn-danger-ghost"
                onClick={clearFile}
                disabled={busy}
                aria-label="Quitar archivo seleccionado"
              >
                <CloseIcon size={13} />
              </button>
            </div>
          )}

          <div className="upload-actions">
            <button type="submit" disabled={busy || !selectedFile}>
              {busy ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  Procesando e indexando…
                </>
              ) : (
                <>
                  <UploadCloudIcon size={16} />
                  Subir documento
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {status.message && (
        <div
          className={status.kind === "error" ? "alert-error" : "alert-ok"}
          role={status.kind === "error" ? "alert" : "status"}
        >
          {status.kind === "error" ? <AlertIcon size={17} /> : <CheckCircleIcon size={17} />}
          <div>
            <div>{status.message}</div>
            {status.sessionExpired && (
              <div className="alert-actions">
                <Link href="/?login=required" className="button btn-sm">
                  Iniciar sesión
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </form>
  );
}

export function DeleteDocumentButton({ id, title }: { id: string; title?: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
      if (res.ok) {
        setConfirming(false);
        router.refresh();
        return;
      }
      if (res.status === 401) {
        setError("Sesión vencida. Volvé a iniciar sesión.");
      } else {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "No se pudo borrar el documento.");
      }
    } catch {
      setError("Error de red al intentar borrar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {confirming ? (
        <div className="delete-confirm-group">
          <button
            type="button"
            className="btn-danger-solid"
            disabled={busy}
            onClick={() => void handleDelete()}
          >
            {busy ? <span className="spinner" aria-hidden="true" /> : null}
            {busy ? "Borrando…" : "Confirmar"}
          </button>
          <button
            type="button"
            className="secondary btn-sm"
            disabled={busy}
            onClick={() => {
              setConfirming(false);
              setError(null);
            }}
          >
            Cancelar
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn-danger-ghost"
          disabled={busy}
          aria-label={title ? `Borrar ${title}` : "Borrar documento"}
          onClick={() => {
            setConfirming(true);
            setError(null);
          }}
        >
          <TrashIcon size={14} />
          Borrar
        </button>
      )}
      {error && (
        <div className="inline-error-text" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
