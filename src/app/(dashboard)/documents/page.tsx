import Link from "next/link";
import { currentUserEmail } from "@/auth";
import { formatDateTime } from "@/components/format";
import { AlertIcon, ChatIcon, FileTextIcon } from "@/components/Icons";
import { DeleteDocumentButton, UploadForm } from "@/components/UploadForm";
import { getPool, hasDatabase } from "@/lib/db";
import { listDocuments, type DocumentRow } from "@/lib/documents";
import { formatDbPageError } from "@/lib/errors";

export const dynamic = "force-dynamic";

function docFormatLabel(doc: DocumentRow): string {
  const mime = doc.mimeType?.toLowerCase() ?? "";
  if (mime.includes("pdf") || doc.title.toLowerCase().endsWith(".pdf")) return "PDF";
  if (mime.includes("markdown") || doc.title.toLowerCase().endsWith(".md")) return "MD";
  return "TXT";
}

export default async function DocumentsPage() {
  const email = (await currentUserEmail())!;
  let docs: DocumentRow[] = [];
  let error: string | null = null;
  if (!hasDatabase()) error = "Falta configurar DATABASE_URL en el servidor.";
  else {
    try {
      docs = await listDocuments(getPool(), email);
    } catch (e) {
      console.error("[documents:page] error al listar documentos", e);
      error = formatDbPageError(e, "tus documentos");
    }
  }

  const totalChunks = docs.reduce((acc, d) => acc + d.chunkCount, 0);

  return (
    <>
      <div className="page-header">
        <div className="page-header-copy">
          <span className="eyebrow">Base de conocimiento</span>
          <h1>Documentos</h1>
          <p className="muted">
            Subí archivos para indexarlos en tu biblioteca privada. Solo tu cuenta puede consultarlos y borrarlos.
          </p>
        </div>
        <div className="row">
          {docs.length > 0 && (
            <>
              <span className="badge neutral">
                {docs.length} {docs.length === 1 ? "documento" : "documentos"}
              </span>
              <span className="badge">
                {totalChunks} {totalChunks === 1 ? "fragmento" : "fragmentos"}
              </span>
            </>
          )}
          <Link href="/chat" className="button secondary btn-sm">
            <ChatIcon size={15} />
            Ir al chat
          </Link>
        </div>
      </div>

      <UploadForm />

      {error && (
        <div className="alert-error" role="alert" style={{ marginBottom: 18 }}>
          <AlertIcon size={17} />
          <span>{error}</span>
        </div>
      )}

      {!error && docs.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon">
            <FileTextIcon size={24} />
          </span>
          <h2>Todavía no subiste documentos</h2>
          <p>
            Cargá un <code>.pdf</code>, <code>.txt</code> o <code>.md</code> en el formulario superior o ingerí
            documentos mediante el webhook firmado para empezar a hacer preguntas con citas.
          </p>
        </div>
      ) : !error ? (
        <section className="card table-card" aria-label="Listado de documentos">
          <div className="table-card-header">
            <h2>Biblioteca indexada</h2>
            <span className="muted">Ordenados por fecha de carga</span>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Título</th>
                  <th>Origen</th>
                  <th>Fragmentos</th>
                  <th>Fecha</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <div className="doc-title-cell">
                        <span className="doc-ext-badge">{docFormatLabel(d)}</span>
                        <div>
                          <div className="doc-title-text">{d.title}</div>
                          <div className="doc-sub-meta">
                            {d.charCount.toLocaleString("es-AR")} caracteres
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {d.source === "sample" ? (
                        <span className="badge sample">documento de ejemplo</span>
                      ) : d.source === "webhook" ? (
                        <span className="badge">webhook</span>
                      ) : (
                        <span className="badge ok">subido</span>
                      )}
                    </td>
                    <td className="num-cell">{d.chunkCount}</td>
                    <td className="num-cell">{formatDateTime(d.createdAt)}</td>
                    <td style={{ textAlign: "right" }}>
                      <DeleteDocumentButton id={d.id} title={d.title} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}
