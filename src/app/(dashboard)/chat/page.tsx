import Link from "next/link";
import { currentUserEmail } from "@/auth";
import { ChatPanel, type ChatDocumentOption } from "@/components/ChatPanel";
import { FileTextIcon } from "@/components/Icons";
import { getPool, hasDatabase } from "@/lib/db";
import { listDocuments } from "@/lib/documents";
import { formatDbPageError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const email = (await currentUserEmail())!;
  let documents: ChatDocumentOption[] = [];
  let initialError: string | null = null;

  if (!hasDatabase()) {
    initialError = "Falta configurar DATABASE_URL en el servidor.";
  } else {
    try {
      const rows = await listDocuments(getPool(), email);
      documents = rows.map((d) => ({
        id: d.id,
        title: d.title,
        source: d.source,
        chunkCount: d.chunkCount,
      }));
    } catch (err) {
      console.error("[chat:page] error al cargar documentos", err);
      initialError = formatDbPageError(err, "tus documentos");
    }
  }

  return (
    <>
      <div className="page-header">
        <div className="page-header-copy">
          <span className="eyebrow">Asistente RAG</span>
          <h1>Chat</h1>
          <p className="muted">
            Orlis responde únicamente con lo que está en tus documentos y cita cada fuente con documento, página y
            fragmento.
          </p>
        </div>
        <div className="row">
          {!initialError && (
            <span className="badge neutral">
              {documents.length} {documents.length === 1 ? "documento" : "documentos"}
            </span>
          )}
          <Link href="/documents" className="button secondary btn-sm">
            <FileTextIcon size={15} />
            Gestionar documentos
          </Link>
        </div>
      </div>
      <ChatPanel documents={documents} initialError={initialError} />
    </>
  );
}
