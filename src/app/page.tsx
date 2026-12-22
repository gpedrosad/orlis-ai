import Link from "next/link";
import { auth } from "@/auth";
import { SignInButton } from "@/components/AuthButtons";
import {
  AlertIcon,
  ArrowRightIcon,
  ChatIcon,
  DatabaseIcon,
  FileTextIcon,
  MetricsIcon,
  OrlisMark,
  QuoteIcon,
  ShieldCheckIcon,
  SparkleIcon,
  TerminalIcon,
  WebhookIcon,
} from "@/components/Icons";
import { ThemeToggle } from "@/components/ThemeToggle";

export default async function Home({ searchParams }: { searchParams: Promise<{ login?: string }> }) {
  const [session, params] = await Promise.all([auth(), searchParams]);

  return (
    <div className="page-shell">
      <div className="ambient-bg" aria-hidden="true">
        <div className="ambient-grid" />
        <div className="ambient-glow ambient-glow-gold" />
        <div className="ambient-glow ambient-glow-cobalt" />
      </div>

      <header className="site-header">
        <div className="site-header-inner">
          <Link href="/" className="brand-link">
            <OrlisMark size={30} />
            <span>Orlis</span>
            <span className="brand-tag">RAG</span>
          </Link>

          <nav className="landing-nav-links" aria-label="Secciones principales">
            <a href="#como-funciona">Cómo funciona</a>
            <a href="#capacidades">Capacidades</a>
          </nav>

          <div className="header-actions">
            <ThemeToggle />
            {session?.user ? (
              <Link className="button btn-sm" href="/chat">
                Ir al chat
                <ArrowRightIcon size={14} />
              </Link>
            ) : (
              <a className="button secondary btn-sm" href="#acceso">
                Acceder
              </a>
            )}
          </div>
        </div>
      </header>

      <main id="main-content">
        <section className="hero-section">
          <div className="container">
            <div className="hero-grid">
              <div className="hero-copy">
                <div className="row">
                  <span className="eyebrow">
                    <span className="eyebrow-dot" aria-hidden="true" />
                    RAG verificable · Postgres + pgvector
                  </span>
                </div>

                <h1 className="hero-title">
                  Orlis: <span className="hero-title-accent">preguntale a tus documentos</span> con citas exactas
                </h1>

                <p className="hero-lead">
                  Subí archivos <strong>PDF, .txt o .md</strong> y hacé preguntas en lenguaje natural. Orlis recupera
                  los fragmentos más relevantes de tu biblioteca privada y responde <strong>citando la fuente</strong>{" "}
                  exacta de cada dato, con costos y latencia reales visibles en Métricas.
                </p>

                {params.login === "required" && !session && (
                  <p className="notice" role="status">
                    <AlertIcon size={18} />
                    <span>Necesitás iniciar sesión para usar Orlis.</span>
                  </p>
                )}

                <div id="acceso" className="hero-cta-panel">
                  {session?.user ? (
                    <div className="hero-signed-in">
                      <div className="hero-signed-in-top">
                        <div>
                          <div className="muted">Sesión activa</div>
                          <strong>Hola, {session.user.name ?? session.user.email}.</strong>
                        </div>
                        <Link className="button" href="/chat">
                          Ir al chat
                          <ArrowRightIcon size={16} />
                        </Link>
                      </div>
                      <div className="row">
                        <Link className="button secondary btn-sm" href="/documents">
                          <FileTextIcon size={15} />
                          Documentos
                        </Link>
                        <Link className="button secondary btn-sm" href="/metrics">
                          <MetricsIcon size={15} />
                          Métricas
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="row">
                        <SignInButton />
                        <a href="#como-funciona" className="button secondary">
                          Ver cómo funciona
                        </a>
                      </div>
                      <p className="hero-cta-note">
                        <ShieldCheckIcon size={16} />
                        <span>Autenticación con Auth.js · tus documentos y consultas quedan aislados por cuenta.</span>
                      </p>
                    </>
                  )}
                </div>

                <div className="hero-pills" aria-label="Tecnologías clave">
                  <span className="tech-pill">PDF · .txt · .md</span>
                  <span className="tech-pill">pgvector HNSW</span>
                  <span className="tech-pill">OpenRouter</span>
                  <span className="tech-pill">Webhook HMAC</span>
                  <span className="tech-pill">Servidor MCP</span>
                </div>
              </div>

              <div className="hero-visual" aria-label="Esquema visual del flujo de Orlis">
                <div className="showcase-frame">
                  <div className="showcase-header">
                    <div className="showcase-dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </div>
                    <span className="showcase-caption">VISTA ESQUEMÁTICA · PIPELINE RAG</span>
                  </div>

                  <div className="showcase-stage">
                    <div className="showcase-node">
                      <div className="showcase-node-header">
                        <span className="showcase-node-label">
                          <FileTextIcon size={15} />
                          1. Ingesta y fragmentación
                        </span>
                        <span className="showcase-node-tag">FastAPI · pypdf</span>
                      </div>
                      <div className="showcase-doc-chips">
                        <span className="showcase-doc-chip">manual.pdf</span>
                        <span className="showcase-doc-chip">notas.md</span>
                        <span className="showcase-doc-chip">guia.txt</span>
                        <span className="showcase-doc-chip">webhook HMAC</span>
                      </div>
                    </div>

                    <div className="showcase-connector" aria-hidden="true">
                      <svg width="24" height="22" viewBox="0 0 24 22" fill="none">
                        <path
                          d="M12 1v16m0 0-5-5m5 5 5-5"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>

                    <div className="showcase-node">
                      <div className="showcase-node-header">
                        <span className="showcase-node-label">
                          <DatabaseIcon size={15} />
                          2. Búsqueda vectorial por usuario
                        </span>
                        <span className="showcase-node-tag">pgvector · coseno</span>
                      </div>
                      <div className="showcase-line">
                        Recupera los fragmentos más cercanos a tu pregunta antes de consultar al LLM.
                      </div>
                    </div>

                    <div className="showcase-connector" aria-hidden="true">
                      <svg width="24" height="22" viewBox="0 0 24 22" fill="none">
                        <path
                          d="M12 1v16m0 0-5-5m5 5 5-5"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>

                    <div className="showcase-node">
                      <div className="showcase-node-header">
                        <span className="showcase-node-label">
                          <SparkleIcon size={15} />
                          3. Respuesta verificada con citas
                        </span>
                        <span className="showcase-node-tag">OpenRouter</span>
                      </div>
                      <div className="showcase-answer-lines">
                        <div className="showcase-line">
                          <span>[PLACEHOLDER: respuesta redactada solo con tus documentos]</span>
                          <span className="showcase-cite-pill">[1]</span>
                        </div>
                      </div>
                      <div className="showcase-source-box">
                        <strong>Fuente [1] · [PLACEHOLDER: título del documento]</strong>
                        <span>pág. N · fragmento k · [PLACEHOLDER: extracto textual citado]</span>
                      </div>
                    </div>

                    <div className="showcase-telemetry" aria-label="Campos registrados en métricas">
                      <span>latencia búsqueda + LLM</span>
                      <span>tokens entrada / salida</span>
                      <span>costo informado</span>
                      <span>feedback sí / no</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="como-funciona" className="landing-section">
          <div className="container">
            <div className="section-header">
              <span className="eyebrow">Flujo extremo a extremo</span>
              <h2>Cómo funciona</h2>
              <p>
                Cada respuesta pasa por un pipeline transparente: sin cajas negras y sin citas inventadas.
              </p>
            </div>

            <ol className="steps-grid" style={{ listStyle: "none", margin: 0, padding: 0 }}>
              <li className="step-card">
                <div className="step-top">
                  <span className="step-num">01</span>
                  <span className="step-icon">
                    <FileTextIcon size={18} />
                  </span>
                </div>
                <h3>Extracción y troceo</h3>
                <p>
                  Un microservicio en Python (FastAPI) extrae el texto de los PDFs conservando el número de página y lo
                  divide en fragmentos; los archivos <code>.txt</code> y <code>.md</code> se procesan directo.
                </p>
              </li>

              <li className="step-card">
                <div className="step-top">
                  <span className="step-num">02</span>
                  <span className="step-icon">
                    <DatabaseIcon size={18} />
                  </span>
                </div>
                <h3>Embeddings en pgvector</h3>
                <p>
                  Cada fragmento se convierte en un vector de embeddings y se almacena en Postgres con índice{" "}
                  <code>pgvector</code>, aislado para el usuario autenticado.
                </p>
              </li>

              <li className="step-card">
                <div className="step-top">
                  <span className="step-num">03</span>
                  <span className="step-icon">
                    <QuoteIcon size={18} />
                  </span>
                </div>
                <h3>Respuesta citando fuentes</h3>
                <p>
                  Ante cada pregunta se recuperan los fragmentos más parecidos y el LLM vía OpenRouter responde
                  citándolos con <code>[n]</code>; las referencias inválidas se descartan automáticamente.
                </p>
              </li>

              <li className="step-card">
                <div className="step-top">
                  <span className="step-num">04</span>
                  <span className="step-icon">
                    <MetricsIcon size={18} />
                  </span>
                </div>
                <h3>Métricas y feedback real</h3>
                <p>
                  Cada consulta registra latencia total, de búsqueda y de LLM, tokens, costo informado y tu valoración
                  útil/no útil, todo auditable en <code>/metrics</code>.
                </p>
              </li>
            </ol>
          </div>
        </section>

        <section id="capacidades" className="landing-section">
          <div className="container">
            <div className="section-header">
              <span className="eyebrow">Arquitectura incluida</span>
              <h2>Todo lo necesario para consultar tus documentos en serio</h2>
              <p>
                Pensado para responder con precisión sobre tu propia base documental e integrarse con tus flujos.
              </p>
            </div>

            <div className="bento-grid">
              <article className="bento-card wide">
                <span className="bento-icon">
                  <ChatIcon size={20} />
                </span>
                <h3>Chat con citas trazables y feedback inmediato</h3>
                <p>
                  Cada respuesta vincula las referencias numeradas con el título del documento, número de página y
                  fragmento exacto. Podés calificar si sirvió para medir la calidad real de tu base.
                </p>
                <div className="bento-meta">
                  <span className="tech-pill">POST /api/ask</span>
                  <span className="tech-pill">POST /api/feedback</span>
                  <span className="tech-pill">Validación de citas</span>
                </div>
              </article>

              <article className="bento-card narrow">
                <span className="bento-icon">
                  <WebhookIcon size={20} />
                </span>
                <h3>Ingesta web y webhook firmado</h3>
                <p>
                  Cargá archivos desde la interfaz hasta 15 MB o automatizá la ingesta mediante{" "}
                  <code>/api/webhooks/ingest</code> con firma HMAC-SHA256, ventana de tiempo y protección anti-replay.
                </p>
                <div className="bento-meta">
                  <span className="tech-pill">HMAC-SHA256</span>
                  <span className="tech-pill">Anti-replay</span>
                </div>
              </article>

              <article className="bento-card narrow">
                <span className="bento-icon">
                  <TerminalIcon size={20} />
                </span>
                <h3>Servidor MCP por stdio</h3>
                <p>
                  Incluye un servidor Model Context Protocol que expone <code>search_documents</code> sobre Postgres +
                  pgvector para consultar tus fragmentos desde clientes MCP compatibles.
                </p>
                <div className="bento-meta">
                  <span className="tech-pill">search_documents</span>
                  <span className="tech-pill">MCP stdio</span>
                </div>
              </article>

              <article className="bento-card wide">
                <span className="bento-icon">
                  <MetricsIcon size={20} />
                </span>
                <h3>Observabilidad real por consulta en /metrics</h3>
                <p>
                  Sin números simulados: el panel calcula percentiles p50 y p95, tiempos de recuperación y generación,
                  tokens consumidos, tasa de respuestas útiles y el costo real informado por OpenRouter.
                </p>
                <div className="bento-meta">
                  <span className="tech-pill">query_logs</span>
                  <span className="tech-pill">p50 / p95</span>
                  <span className="tech-pill">Costo real OpenRouter</span>
                </div>
              </article>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container site-footer-inner">
          <div className="row">
            <OrlisMark size={24} />
            <strong>Orlis</strong>
            <span className="muted">· RAG sobre tus documentos con citas verificables</span>
          </div>
          <nav className="footer-links" aria-label="Navegación rápida">
            <Link href="/chat">Chat</Link>
            <Link href="/documents">Documentos</Link>
            <Link href="/metrics">Métricas</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
