import { currentUserEmail } from "@/auth";
import { DeleteDocumentButton, UploadForm } from "@/components/UploadForm";
import { getPool, hasDatabase } from "@/lib/db";
import { listDocuments, type DocumentRow } from "@/lib/documents";

export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  const email = (await currentUserEmail())!;
  let docs: DocumentRow[] = [];
  let error: string | null = null;
  if (!hasDatabase()) error = "Falta configurar DATABASE_URL.";
  else {
    try {
      docs = await listDocuments(getPool(), email);
    } catch (e) {
      error = e instanceof Error ? e.message : "Error al leer documentos";
    }
  }

  return (
    <>
      <h1>Documentos</h1>
      <UploadForm />
      {error && <p className="error">{error}</p>}
      <div className="card">
        {docs.length === 0 ? (
          <p className="muted">Todavía no subiste documentos.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Título</th>
                <th>Origen</th>
                <th>Fragmentos</th>
                <th>Fecha</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <td>{d.title}</td>
                  <td>
                    {d.source === "sample" ? (
                      <span className="badge sample">documento de ejemplo</span>
                    ) : (
                      <span className="badge">{d.source === "webhook" ? "webhook" : "subido"}</span>
                    )}
                  </td>
                  <td>{d.chunkCount}</td>
                  <td>{d.createdAt.toLocaleString("es-AR")}</td>
                  <td>
                    <DeleteDocumentButton id={d.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
