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
            <a href="#decisiones">Stack y decisiones</a>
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
                    Proyecto de portfolio · Gonzalo Pedrosa
                  </span>
                </div>

                <h1 className="hero-title">
                  Orlis: <span className="hero-title-accent">agente RAG sobre documentos</span> con citas verificables
                </h1>

                <p className="hero-lead">
                  Aplicación full-stack en <strong>Next.js 16 + TypeScript</strong> para subir archivos{" "}
                  <strong>PDF, .txt o .md</strong> y hacer preguntas en lenguaje natural. Recupera los fragmentos más
                  relevantes con <strong>Postgres + pgvector</strong>, responde solo a partir de tus fuentes citando
                  documento, página y fragmento, y registra latencia, tokens y costo reales por consulta.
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
                        <a href="#decisiones" className="button secondary">
                          Ver stack y arquitectura
                        </a>
                      </div>
                      <p className="hero-cta-note">
                        <ShieldCheckIcon size={16} />
                        <span>
                          Login con Google vía Auth.js (JWT) · documentos, vectores y métricas aislados por cuenta.
                        </span>
                      </p>
                    </>
                  )}
                </div>

                <div className="hero-pills" aria-label="Stack principal">
                  <span className="tech-pill">Next.js 16 · TypeScript</span>
                  <span className="tech-pill">Postgres + pgvector</span>
                  <span className="tech-pill">FastAPI · pypdf</span>
                  <span className="tech-pill">OpenRouter · DeepSeek</span>
                  <span className="tech-pill">Webhook HMAC</span>
                  <span className="tech-pill">MCP stdio</span>
                </div>
              </div>

              <div className="hero-visual" aria-label="Esquema del pipeline RAG de Orlis">
                <div className="showcase-frame">
                  <div className="showcase-header">
                    <div className="showcase-dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </div>
                    <span className="showcase-caption">EJEMPLO ILUSTRATIVO · DOC. FICTICIO (evals/docs)</span>
                  </div>

                  <div className="showcase-stage">
                    <div className="showcase-node">
                      <div className="showcase-node-header">
                        <span className="showcase-node-label">
                          <FileTextIcon size={15} />
                          1. Ingesta y troceo por oraciones
                        </span>
                        <span className="showcase-node-tag">FastAPI · pypdf</span>
                      </div>
                      <div className="showcase-doc-chips">
                        <span className="showcase-doc-chip">manual-licencias.md</span>
                        <span className="showcase-doc-chip">PDF con páginas</span>
                        <span className="showcase-doc-chip">.txt / .md</span>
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
                          2. Recuperación top-k aislada por cuenta
                        </span>
                        <span className="showcase-node-tag">pgvector · HNSW</span>
                      </div>
                      <div className="showcase-line">
                        Consulta vectorial por distancia coseno filtrada por <code>owner_email</code> antes de llamar al
                        LLM.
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
                          3. Respuesta validada con cita clickeable
                        </span>
                        <span className="showcase-node-tag">deepseek-v4.1-flash</span>
                      </div>
                      <div className="showcase-answer-lines">
                        <div className="showcase-line">
                          <span>Durante el primer año de antigüedad corresponden 15 días hábiles de vacaciones.</span>
                          <span className="showcase-cite-pill">[1]</span>
                        </div>
                      </div>
                      <div className="showcase-source-box">
                        <strong>Fuente [1] · manual-licencias.md (ejemplo ficticio)</strong>
                        <span>
                          fragmento 1 · &ldquo;Durante el primer año de antigüedad, cada persona recibe 15 días hábiles
                          de vacaciones...&rdquo;
                        </span>
                      </div>
                    </div>

                    <div className="showcase-telemetry" aria-label="Campos registrados por cada pregunta">
                      <span>latencia búsqueda + LLM</span>
                      <span>tokens entrada / salida</span>
                      <span>usage.cost real</span>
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
                Cada consulta recorre un pipeline determinístico y auditable: sin respuestas sin respaldo y sin citas
                fuera de rango.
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
                  Un microservicio Python (FastAPI + <code>pypdf</code>) extrae PDFs página por página y los divide por
                  oraciones con solapamiento. Sin extractor, los <code>.txt</code> y <code>.md</code> usan el mismo
                  algoritmo en TypeScript.
                </p>
              </li>

              <li className="step-card">
                <div className="step-top">
                  <span className="step-num">02</span>
                  <span className="step-icon">
                    <DatabaseIcon size={18} />
                  </span>
                </div>
                <h3>Vectores en pgvector</h3>
                <p>
                  Cada fragmento se vectoriza detrás de la interfaz <code>EmbeddingProvider</code> y se guarda en
                  Postgres (<code>vector(1536)</code>, índice HNSW) en una transacción junto con los metadatos del
                  documento.
                </p>
              </li>

              <li className="step-card">
                <div className="step-top">
                  <span className="step-num">03</span>
                  <span className="step-icon">
                    <QuoteIcon size={18} />
                  </span>
                </div>
                <h3>Prompt acotado y citas válidas</h3>
                <p>
                  Se recuperan los fragmentos top-k del usuario y se pasan delimitados al LLM vía OpenRouter. Las citas{" "}
                  <code>[n]</code> se validan contra las fuentes reales; las referencias inválidas se descartan y las
                  preguntas fuera de alcance no citan nada.
                </p>
              </li>

              <li className="step-card">
                <div className="step-top">
                  <span className="step-num">04</span>
                  <span className="step-icon">
                    <MetricsIcon size={18} />
                  </span>
                </div>
                <h3>Métricas reales en Postgres</h3>
                <p>
                  Cada pregunta (exitosa o fallida) registra latencia total, de recuperación y de LLM, tokens,{" "}
                  <code>usage.cost</code> informado por OpenRouter y feedback útil/no útil, visibles en{" "}
                  <code>/metrics</code>.
                </p>
              </li>
            </ol>
          </div>
        </section>

        <section id="decisiones" className="landing-section">
          <div className="container">
            <div className="section-header">
              <span className="eyebrow">Ingeniería y trade-offs</span>
              <h2>Stack y decisiones técnicas</h2>
              <p>
                Pensado como pieza de portfolio auditable: cada decisión principal está documentada en ADRs dentro de{" "}
                <code>docs/adr/</code> y verificada por CI sin secretos.
              </p>
            </div>

            <div className="bento-grid">
              <article className="bento-card wide">
                <span className="bento-icon">
                  <SparkleIcon size={20} />
                </span>
                <h3>OpenRouter + modelo económico detrás de interfaces</h3>
                <p>
                  Usa <code>deepseek/deepseek-v4.1-flash</code> por defecto (configurable con{" "}
                  <code>OPENROUTER_MODEL</code>) para mantener un costo bajo en tareas acotadas de lectura y cita.{" "}
                  <code>ChatProvider</code>, <code>EmbeddingProvider</code> y <code>VectorStore</code> permiten alternar
                  a implementaciones locales determinísticas (<code>mock</code> / <code>hash</code>) en tests y CI.
                </p>
                <div className="bento-meta">
                  <span className="tech-pill">ADR 0001</span>
                  <span className="tech-pill">deepseek-v4.1-flash</span>
                  <span className="tech-pill">Sin lock-in</span>
                </div>
              </article>

              <article className="bento-card narrow">
                <span className="bento-icon">
                  <DatabaseIcon size={20} />
                </span>
                <h3>Una sola base: Postgres + pgvector</h3>
                <p>
                  Documentos, chunks vectoriales (HNSW coseno), <code>query_logs</code> y anti-replay del webhook viven
                  en Postgres con SQL explícito (<code>pg</code>), evitando sincronizar una base vectorial dedicada.
                </p>
                <div className="bento-meta">
                  <span className="tech-pill">ADR 0002</span>
                  <span className="tech-pill">HNSW coseno</span>
                </div>
              </article>

              <article className="bento-card narrow">
                <span className="bento-icon">
                  <FileTextIcon size={20} />
                </span>
                <h3>Extractor PDF aislado en Python</h3>
                <p>
                  La extracción de PDFs corre en un microservicio FastAPI (<code>pypdf</code>) con su propio{" "}
                  <code>Dockerfile</code> y tests <code>pytest</code>, desacoplado del runtime Node y listo para
                  extenderse con OCR si hiciera falta.
                </p>
                <div className="bento-meta">
                  <span className="tech-pill">ADR 0003</span>
                  <span className="tech-pill">FastAPI · Docker</span>
                </div>
              </article>

              <article className="bento-card wide">
                <span className="bento-icon">
                  <ShieldCheckIcon size={20} />
                </span>
                <h3>Evals, tests y CI en GitHub Actions sin secretos</h3>
                <p>
                  Incluye 13 casos de evaluación sobre documentos ficticios propios que miden recuperación, contenido y
                  citas por separado, junto con Vitest, tests de integración contra <code>pgvector:pg17</code>,
                  Playwright, <code>ruff + pytest</code> y validación de build Docker en cada push.
                </p>
                <div className="bento-meta">
                  <span className="tech-pill">Vitest + Playwright</span>
                  <span className="tech-pill">13 evals</span>
                  <span className="tech-pill">Sentry opcional</span>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section id="capacidades" className="landing-section">
          <div className="container">
            <div className="section-header">
              <span className="eyebrow">Funcionalidades implementadas</span>
              <h2>Interfaz, integraciones y observabilidad real</h2>
              <p>
                Todo lo necesario para ingerir documentos, consultarlos con trazabilidad y exponer búsqueda semántica a
                otros sistemas.
              </p>
            </div>

            <div className="bento-grid">
              <article className="bento-card wide">
                <span className="bento-icon">
                  <ChatIcon size={20} />
                </span>
                <h3>Chat con citas interactivas y filtro por documentos</h3>
                <p>
                  Cada referencia <code>[n]</code> resalta y desplaza hasta su fuente con título, página, número de
                  fragmento, similitud y texto completo expandible. También podés limitar una pregunta a documentos
                  específicos e inspeccionar los fragmentos consultados cuando no hubo respaldo.
                </p>
                <div className="bento-meta">
                  <span className="tech-pill">POST /api/ask</span>
                  <span className="tech-pill">POST /api/feedback</span>
                  <span className="tech-pill">ADR 0004</span>
                </div>
              </article>

              <article className="bento-card narrow">
                <span className="bento-icon">
                  <WebhookIcon size={20} />
                </span>
                <h3>Webhook firmado de ingesta</h3>
                <p>
                  Endpoint <code>POST /api/webhooks/ingest</code> con firma HMAC-SHA256 sobre timestamp y cuerpo,
                  ventana de tolerancia configurable y control anti-replay persistido en Postgres.
                </p>
                <div className="bento-meta">
                  <span className="tech-pill">HMAC-SHA256</span>
                  <span className="tech-pill">ADR 0005</span>
                </div>
              </article>

              <article className="bento-card narrow">
                <span className="bento-icon">
                  <TerminalIcon size={20} />
                </span>
                <h3>Servidor MCP por stdio</h3>
                <p>
                  Expone la herramienta <code>search_documents</code> mediante Model Context Protocol sobre Postgres +
                  pgvector, fijando el propietario por entorno para no exponer documentos de terceros.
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
                <h3>Panel de métricas sin datos inventados</h3>
                <p>
                  Lee exclusivamente registros reales de <code>query_logs</code>: percentiles p50 y p95, desglose entre
                  búsqueda vectorial y LLM, tokens, tasa de respuestas útiles y costo real informado por el proveedor (o{" "}
                  <em>desconocido</em> si no viene el dato).
                </p>
                <div className="bento-meta">
                  <span className="tech-pill">p50 / p95</span>
                  <span className="tech-pill">Tasa de error real</span>
                  <span className="tech-pill">Sin estimaciones falsas</span>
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
            <span className="muted">· Proyecto de portfolio de Gonzalo Pedrosa · RAG con citas verificables</span>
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
