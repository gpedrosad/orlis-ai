import Link from "next/link";
import { auth } from "@/auth";
import { SignInButton } from "@/components/AuthButtons";

export default async function Home({ searchParams }: { searchParams: Promise<{ login?: string }> }) {
  const [session, params] = await Promise.all([auth(), searchParams]);
  return (
    <main>
      <h1>Orlis</h1>
      <p>
        Subí PDFs o textos y hacé preguntas. Orlis responde <strong>citando la fuente</strong> exacta de cada dato
        (RAG con Postgres + pgvector y un modelo económico vía OpenRouter).
      </p>
      {params.login === "required" && !session && (
        <p className="notice" role="status">
          Necesitás iniciar sesión para usar Orlis.
        </p>
      )}
      <div className="card">
        {session?.user ? (
          <div className="row">
            <span>Hola, {session.user.name ?? session.user.email}.</span>
            <Link className="button" href="/chat">
              Ir al chat
            </Link>
          </div>
        ) : (
          <SignInButton />
        )}
      </div>
      <div className="card">
        <h2>Cómo funciona</h2>
        <ol>
          <li>Un microservicio en Python (FastAPI) extrae el texto de los PDFs y lo trocea.</li>
          <li>Cada fragmento se convierte en un embedding y se guarda en Postgres con pgvector.</li>
          <li>Ante una pregunta se recuperan los fragmentos más parecidos y el LLM responde citándolos.</li>
          <li>Cada pregunta registra costo, latencia, tokens y tu feedback: todo visible en Métricas.</li>
        </ol>
      </div>
    </main>
  );
}
