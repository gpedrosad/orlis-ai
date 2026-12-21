import Link from "next/link";
import { ChatPanel } from "@/components/ChatPanel";
import { FileTextIcon } from "@/components/Icons";

export default function ChatPage() {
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
        <Link href="/documents" className="button secondary btn-sm">
          <FileTextIcon size={15} />
          Gestionar documentos
        </Link>
      </div>
      <ChatPanel />
    </>
  );
}
