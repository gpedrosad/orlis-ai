"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function UploadForm() {
  const router = useRouter();
  const [status, setStatus] = useState<{ kind: "idle" | "busy" | "ok" | "error"; message?: string }>({
    kind: "idle",
  });

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setStatus({ kind: "busy" });
    const res = await fetch("/api/documents", { method: "POST", body: new FormData(form) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setStatus({ kind: "ok", message: `Documento procesado en ${data.chunkCount} fragmentos.` });
      form.reset();
      router.refresh();
    } else {
      setStatus({ kind: "error", message: data.error ?? "Error al subir" });
    }
  }

  return (
    <form onSubmit={onSubmit} className="card">
      <h2>Subir documento</h2>
      <p className="muted">PDF, .txt o .md, hasta 15 MB.</p>
      <div className="row">
        <input type="text" name="title" placeholder="Título (opcional)" aria-label="Título" />
        <input type="file" name="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" required />
        <button type="submit" disabled={status.kind === "busy"}>
          {status.kind === "busy" ? "Procesando…" : "Subir"}
        </button>
      </div>
      {status.message && <p className={status.kind === "error" ? "error" : "muted"}>{status.message}</p>}
    </form>
  );
}

export function DeleteDocumentButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch(`/api/documents/${id}`, { method: "DELETE" });
        setBusy(false);
        router.refresh();
      }}
    >
      Borrar
    </button>
  );
}
