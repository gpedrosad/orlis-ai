"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { AlertIcon, CheckCircleIcon, CloseIcon, FileTextIcon, TrashIcon, UploadCloudIcon } from "./Icons";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadForm() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<{ kind: "idle" | "busy" | "ok" | "error"; message?: string }>({
    kind: "idle",
  });

  function clearFile() {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    if (status.kind !== "idle") setStatus({ kind: "idle" });
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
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
    if ((!(currentFile instanceof File) || currentFile.size === 0) && selectedFile) {
      formData.set("file", selectedFile);
    }

    setStatus({ kind: "busy" });
    try {
      const res = await fetch("/api/documents", { method: "POST", body: formData });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatus({ kind: "ok", message: `Documento procesado en ${data.chunkCount} fragmentos.` });
        form.reset();
        setSelectedFile(null);
        router.refresh();
      } else {
        setStatus({ kind: "error", message: data.error ?? "Error al subir el documento." });
      }
    } catch {
      setStatus({ kind: "error", message: "Error de red al subir el documento." });
    }
  }

  return (
    <form onSubmit={onSubmit} className="card upload-card">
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
            setDragging(true);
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
            required={!selectedFile}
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
                aria-label="Quitar archivo seleccionado"
              >
                <CloseIcon size={13} />
              </button>
            </div>
          )}

          <div className="upload-actions">
            <button type="submit" disabled={status.kind === "busy"}>
              {status.kind === "busy" ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  Procesando…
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
          <span>{status.message}</span>
        </div>
      )}
    </form>
  );
}

export function DeleteDocumentButton({ id, title }: { id: string; title?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      className="btn-danger-ghost"
      disabled={busy}
      aria-label={title ? `Borrar ${title}` : "Borrar documento"}
      onClick={async () => {
        setBusy(true);
        try {
          await fetch(`/api/documents/${id}`, { method: "DELETE" });
          router.refresh();
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <span className="spinner" aria-hidden="true" /> : <TrashIcon size={14} />}
      {busy ? "Borrando…" : "Borrar"}
    </button>
  );
}
