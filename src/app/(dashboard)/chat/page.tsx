import { ChatPanel } from "@/components/ChatPanel";

export default function ChatPage() {
  return (
    <>
      <h1>Chat</h1>
      <p className="muted">Orlis responde solo con lo que está en tus documentos y cita cada fuente.</p>
      <ChatPanel />
    </>
  );
}
