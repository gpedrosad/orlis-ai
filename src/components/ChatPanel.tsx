"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { splitBold, tokenizeAnswerCitations } from "@/lib/rag/citations";
import { formatUsd } from "./format";
import {
  AlertIcon,
  ChatIcon,
  CheckCircleIcon,
  ClockIcon,
  FileTextIcon,
  QuoteIcon,
  SendIcon,
  SparkleIcon,
  ThumbDownIcon,
  ThumbUpIcon,
} from "./Icons";

export interface ChatDocumentOption {
  id: string;
  title: string;
  source: "upload" | "webhook" | "sample";
  chunkCount: number;
}

interface Citation {
  n: number;
  documentId?: string;
  documentTitle: string;
  page: number | null;
  chunkIndex: number;
  snippet: string;
  content?: string;
  score?: number;
}

interface RetrievedSource {
  n: number;
  documentId: string;
  documentTitle: string;
  page: number | null;
  chunkIndex: number;
  snippet: string;
  score: number;
}

interface AskResponse {
  queryId: string;
  answer: string;
  citations: Citation[];
  invalidCitations?: number[];
  noDocuments?: boolean;
  truncated?: boolean;
  retrievedSources?: RetrievedSource[];
  metrics: {
    model: string;
    latencyMs: number;
    retrievalMs?: number;
    llmMs?: number;
    inputTokens: number | null;
    outputTokens: number | null;
    costUsd: number | null;
  };
}

interface Turn {
  id: number;
  question: string;
  documentIds?: string[];
  response?: AskResponse;
  error?: string;
  sessionExpired?: boolean;
  feedback?: boolean;
  feedbackBusy?: boolean;
  feedbackError?: string;
}

interface ChatPanelProps {
  documents?: ChatDocumentOption[];
  initialError?: string | null;
}

const MAX_QUESTION_CHARS = 2000;

const SUGGESTED_PROMPTS = [
  "Resumí los puntos principales de mis documentos citando cada fuente.",
  "¿Qué requisitos, plazos o condiciones figuran en los documentos?",
  "¿Qué definiciones o procedimientos clave aparecen mencionados?",
];

function renderAnswerWithCitations(
  answer: string,
  citations: Citation[],
  onSelectCitation: (n: number) => void,
) {
  const validNums = new Set(citations.map((c) => c.n));
  return splitBold(answer).map((segment, idx) => {
    const content = renderCitationTokens(segment.value, validNums, onSelectCitation);
    return segment.bold ? <strong key={idx}>{content}</strong> : <Fragment key={idx}>{content}</Fragment>;
  });
}

function renderCitationTokens(text: string, validNums: ReadonlySet<number>, onSelectCitation: (n: number) => void) {
  return tokenizeAnswerCitations(text, validNums).map((token, idx) => {
    if (token.kind === "text") return <Fragment key={idx}>{token.value}</Fragment>;
    return (
      <button
        key={idx}
        type="button"
        className="inline-cite-btn"
        onClick={() => onSelectCitation(token.n)}
        aria-label={`Ver fuente ${token.n}`}
      >
        [{token.n}]
      </button>
    );
  });
}

function formatScorePct(score?: number): string | null {
  if (typeof score !== "number" || !Number.isFinite(score) || score <= 0) return null;
  return `${Math.round(Math.min(1, score) * 100)}% similitud`;
}

function fallbackHttpError(status: number): string {
  if (status === 429) return "Se alcanzó el límite temporal de solicitudes. Esperá unos segundos e intentá de nuevo.";
  if (status === 504) return "La consulta superó el tiempo máximo de espera. Intentá de nuevo.";
  if (status >= 500) return "El servidor o el proveedor de IA no pudo completar la consulta. Intentá de nuevo.";
  return "No se pudo procesar tu pregunta.";
}

export function ChatPanel({ documents = [], initialError = null }: ChatPanelProps) {
  const [question, setQuestion] = useState("");
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loading, setLoading] = useState(false);
  const [highlightedCite, setHighlightedCite] = useState<{ turnId: number; n: number } | null>(null);
  const [expandedCites, setExpandedCites] = useState<Record<string, boolean>>({});

  const hasDocuments = documents.length > 0;
  const trimmed = question.trim();
  const isTooLong = trimmed.length > MAX_QUESTION_CHARS;
  const canSend = hasDocuments && !initialError && trimmed.length >= 3 && !isTooLong && !loading;

  function toggleDocFilter(docId: string) {
    setSelectedDocIds((prev) => (prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]));
  }

  function toggleExpandCitation(key: string) {
    setExpandedCites((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function executeQuestion(q: string, docIdsOverride?: string[]) {
    if (q.length < 3 || q.length > MAX_QUESTION_CHARS || loading) return;
    const activeDocIds = docIdsOverride ?? (selectedDocIds.length > 0 ? [...selectedDocIds] : undefined);

    setLoading(true);
    const nextId = Date.now() + Math.floor(Math.random() * 1000);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          ...(activeDocIds?.length ? { documentIds: activeDocIds } : {}),
        }),
      });
      const data = (await res.json().catch(() => null)) as (AskResponse & { error?: string }) | null;

      if (res.status === 401) {
        setTurns((t) => [
          {
            id: nextId,
            question: q,
            documentIds: activeDocIds,
            sessionExpired: true,
            error: "Tu sesión venció o fue cerrada. Volvé a iniciar sesión con Google para continuar.",
          },
          ...t,
        ]);
        return;
      }

      if (res.ok && data) {
        setTurns((t) => [{ id: nextId, question: q, documentIds: activeDocIds, response: data }, ...t]);
      } else {
        setTurns((t) => [
          {
            id: nextId,
            question: q,
            documentIds: activeDocIds,
            error: data?.error ?? fallbackHttpError(res.status),
          },
          ...t,
        ]);
      }
    } catch {
      setTurns((t) => [
        {
          id: nextId,
          question: q,
          documentIds: activeDocIds,
          error: "No se pudo conectar con el servidor. Verificá tu conexión e intentá de nuevo.",
        },
        ...t,
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function submitQuestion() {
    if (!canSend) return;
    const q = trimmed;
    setQuestion("");
    await executeQuestion(q);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitQuestion();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      void submitQuestion();
    }
  }

  async function sendFeedback(turnId: number, helpful: boolean) {
    const turn = turns.find((x) => x.id === turnId);
    if (!turn?.response || turn.feedback !== undefined || turn.feedbackBusy) return;

    setTurns((prev) => prev.map((x) => (x.id === turnId ? { ...x, feedbackBusy: true, feedbackError: undefined } : x)));
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queryId: turn.response.queryId, helpful }),
      });
      if (res.ok) {
        setTurns((prev) => prev.map((x) => (x.id === turnId ? { ...x, feedback: helpful, feedbackBusy: false } : x)));
      } else if (res.status === 401) {
        setTurns((prev) =>
          prev.map((x) =>
            x.id === turnId
              ? {
                  ...x,
                  feedbackBusy: false,
                  feedbackError: "Tu sesión venció. Volvé a iniciar sesión para guardar tu calificación.",
                }
              : x,
          ),
        );
      } else {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setTurns((prev) =>
          prev.map((x) =>
            x.id === turnId
              ? { ...x, feedbackBusy: false, feedbackError: data?.error ?? "No se pudo guardar tu calificación." }
              : x,
          ),
        );
      }
    } catch {
      setTurns((prev) =>
        prev.map((x) =>
          x.id === turnId
            ? { ...x, feedbackBusy: false, feedbackError: "Error de red al guardar el feedback. Podés reintentar." }
            : x,
        ),
      );
    }
  }

  function focusCitation(turnId: number, n: number) {
    setHighlightedCite({ turnId, n });
    const el = document.getElementById(`cite-${turnId}-${n}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  return (
    <div className="chat-stack">
      {initialError && (
        <div className="alert-error" role="alert">
          <AlertIcon size={17} />
          <div>
            <div>{initialError}</div>
            <div className="alert-actions">
              <button type="button" className="secondary btn-sm" onClick={() => window.location.reload()}>
                Recargar página
              </button>
            </div>
          </div>
        </div>
      )}

      {!initialError && !hasDocuments ? (
        <div className="empty-state">
          <span className="empty-state-icon">
            <FileTextIcon size={24} />
          </span>
          <h2>Todavía no tenés documentos indexados</h2>
          <p>
            Orlis responde únicamente sobre tu biblioteca privada. Subí al menos un archivo <code>.pdf</code>,{" "}
            <code>.txt</code> o <code>.md</code> para empezar a hacer preguntas con citas verificables.
          </p>
          <Link href="/documents" className="button btn-sm">
            <FileTextIcon size={15} />
            Subir primer documento
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="chat-composer">
          {documents.length > 1 && (
            <div className="doc-scope-bar">
              <div className="doc-scope-header">
                <span>
                  {selectedDocIds.length === 0
                    ? `Buscando en toda tu biblioteca (${documents.length} documentos)`
                    : `Filtrado a ${selectedDocIds.length} de ${documents.length} documentos`}
                </span>
                {selectedDocIds.length > 0 && (
                  <button
                    type="button"
                    className="citation-expand-btn"
                    onClick={() => setSelectedDocIds([])}
                    disabled={loading}
                  >
                    Buscar en todos
                  </button>
                )}
              </div>
              <div className="doc-scope-chips" role="group" aria-label="Filtrar documentos a consultar">
                <button
                  type="button"
                  className={`doc-scope-chip${selectedDocIds.length === 0 ? " active" : ""}`}
                  onClick={() => setSelectedDocIds([])}
                  disabled={loading}
                >
                  Todos ({documents.length})
                </button>
                {documents.slice(0, 10).map((doc) => {
                  const active = selectedDocIds.includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      className={`doc-scope-chip${active ? " active" : ""}`}
                      onClick={() => toggleDocFilter(doc.id)}
                      disabled={loading}
                      title={doc.title}
                      aria-pressed={active}
                    >
                      {doc.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label htmlFor="q" className="field-label">
            Tu pregunta
          </label>
          <textarea
            id="q"
            className="chat-textarea"
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={onKeyDown}
            disabled={loading || Boolean(initialError)}
            placeholder="¿Qué información necesitás buscar en tus documentos?"
          />

          <div className="chat-composer-footer">
            <span className={`chat-hint${isTooLong ? " error" : ""}`}>
              {isTooLong
                ? `La pregunta supera el máximo de ${MAX_QUESTION_CHARS} caracteres (${trimmed.length}/${MAX_QUESTION_CHARS}).`
                : trimmed.length > 0 && trimmed.length < 3
                  ? "Escribí al menos 3 caracteres para preguntar."
                  : trimmed.length > 1600
                    ? `${trimmed.length}/${MAX_QUESTION_CHARS} caracteres · Ctrl / ⌘ + Enter para enviar.`
                    : "Atajo: Ctrl / ⌘ + Enter para enviar."}
            </span>
            <button type="submit" disabled={!canSend}>
              {loading ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  Buscando…
                </>
              ) : (
                <>
                  <SendIcon size={15} />
                  Preguntar
                </>
              )}
            </button>
          </div>

          {turns.length === 0 && !initialError && (
            <div className="prompt-starters" aria-label="Ejemplos de consultas">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="starter-chip"
                  onClick={() => setQuestion(prompt)}
                  disabled={loading}
                >
                  <SparkleIcon size={13} />
                  {prompt}
                </button>
              ))}
            </div>
          )}
        </form>
      )}

      {loading && (
        <article className="card skeleton-card" aria-live="polite" aria-busy="true">
          <div className="row">
            <span className="spinner" aria-hidden="true" />
            <strong>Buscando fragmentos relevantes y redactando respuesta con citas…</strong>
          </div>
          <div className="skeleton-line" style={{ width: "86%" }} />
          <div className="skeleton-line" style={{ width: "72%" }} />
          <div className="skeleton-line" style={{ width: "48%" }} />
        </article>
      )}

      {!loading && !initialError && hasDocuments && turns.length === 0 && (
        <div className="empty-state">
          <span className="empty-state-icon">
            <ChatIcon size={24} />
          </span>
          <h2>Listo para consultar tus documentos</h2>
          <p>
            Escribí una pregunta arriba o elegí una sugerencia. Cada dato respaldado incluirá su cita clickeable con
            documento, página y fragmento exacto.
          </p>
        </div>
      )}

      {turns.map((t) => (
        <article key={t.id} className="card turn-card">
          <div className="turn-question-box">
            <span className="turn-question-badge">Pregunta</span>
            <p className="turn-question-text">{t.question}</p>
          </div>

          {t.error && (
            <div className="alert-error" role="alert">
              <AlertIcon size={17} />
              <div>
                <div>{t.error}</div>
                <div className="alert-actions">
                  {t.sessionExpired ? (
                    <Link href="/?login=required" className="button btn-sm">
                      Iniciar sesión
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="secondary btn-sm"
                      disabled={loading}
                      /* [] = toda la biblioteca, como se preguntó, aunque ahora haya un filtro elegido. */
                      onClick={() => void executeQuestion(t.question, t.documentIds ?? [])}
                    >
                      Reintentar pregunta
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {t.response && (
            <>
              <p className="answer">
                {renderAnswerWithCitations(t.response.answer, t.response.citations, (n) => focusCitation(t.id, n))}
              </p>

              {t.response.truncated && (
                <div className="notice" role="status">
                  <AlertIcon size={16} />
                  <span>
                    La respuesta se cortó por el límite de longitud y puede estar incompleta. Probá con una pregunta más
                    específica.
                  </span>
                </div>
              )}

              {t.response.invalidCitations && t.response.invalidCitations.length > 0 && (
                <div className="notice" role="status">
                  <AlertIcon size={16} />
                  <span>
                    Validación de citas: se descartaron {t.response.invalidCitations.length}{" "}
                    {t.response.invalidCitations.length === 1
                      ? "referencia fuera del rango recuperado"
                      : "referencias fuera del rango recuperado"}
                    .
                  </span>
                </div>
              )}

              {t.response.citations.length > 0 ? (
                <section className="citations-section" aria-label="Fuentes citadas">
                  <h2 className="citations-heading">
                    <QuoteIcon size={15} />
                    Fuentes citadas ({t.response.citations.length})
                  </h2>
                  <ol className="citations">
                    {t.response.citations.map((c) => {
                      const isHighlighted = highlightedCite?.turnId === t.id && highlightedCite.n === c.n;
                      const citeKey = `${t.id}-${c.n}`;
                      const isExpanded = Boolean(expandedCites[citeKey]);
                      const canExpand = Boolean(c.content && c.content.length > c.snippet.length);
                      const scoreLabel = formatScorePct(c.score);

                      return (
                        <li
                          key={c.n}
                          id={`cite-${t.id}-${c.n}`}
                          value={c.n}
                          className={`citation-item${isHighlighted ? " highlighted" : ""}`}
                        >
                          <div className="citation-header">
                            <span className="citation-num">[{c.n}]</span>
                            <span className="citation-title">{c.documentTitle}</span>
                            {scoreLabel && <span className="citation-score">{scoreLabel}</span>}
                          </div>
                          <div className="citation-meta">
                            {c.page ? `pág. ${c.page} · ` : ""}fragmento {c.chunkIndex + 1}
                          </div>
                          <blockquote className="citation-snippet">
                            {isExpanded && c.content ? c.content : c.snippet}
                          </blockquote>
                          {canExpand && (
                            <button
                              type="button"
                              className="citation-expand-btn"
                              onClick={() => toggleExpandCitation(citeKey)}
                              aria-expanded={isExpanded}
                            >
                              {isExpanded ? "Ver menos" : "Ver fragmento completo"}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ) : t.response.noDocuments ? (
                <div className="notice" role="status">
                  <FileTextIcon size={17} />
                  <div>
                    <div>No se encontraron fragmentos para responder.</div>
                    <div className="alert-actions">
                      <Link href="/documents" className="button secondary btn-sm">
                        Ir a Documentos
                      </Link>
                    </div>
                  </div>
                </div>
              ) : (
                <section className="citations-section" aria-label="Sin citas verificadas">
                  <div className="notice" role="status">
                    <AlertIcon size={16} />
                    <span>
                      Sin citas: la pregunta quedó fuera del alcance de tus documentos o no hubo respaldo suficiente para
                      citar una fuente.
                    </span>
                  </div>
                  {t.response.retrievedSources && t.response.retrievedSources.length > 0 && (
                    <details className="retrieved-details">
                      <summary>
                        Ver los {t.response.retrievedSources.length} fragmentos consultados en pgvector
                      </summary>
                      <ol className="citations">
                        {t.response.retrievedSources.map((s) => {
                          const scoreLabel = formatScorePct(s.score);
                          return (
                            <li key={s.n} className="citation-item">
                              <div className="citation-header">
                                <span className="citation-num">[{s.n}]</span>
                                <span className="citation-title">{s.documentTitle}</span>
                                {scoreLabel && <span className="citation-score">{scoreLabel}</span>}
                              </div>
                              <div className="citation-meta">
                                {s.page ? `pág. ${s.page} · ` : ""}fragmento {s.chunkIndex + 1}
                              </div>
                              <blockquote className="citation-snippet">{s.snippet}</blockquote>
                            </li>
                          );
                        })}
                      </ol>
                    </details>
                  )}
                </section>
              )}

              <div className="turn-footer">
                <div className="turn-metrics" aria-label="Métricas de la consulta">
                  <span className="turn-metric-pill">{t.response.metrics.model}</span>
                  <span className="turn-metric-pill">
                    <ClockIcon size={12} style={{ verticalAlign: "-1px", marginRight: 4 }} />
                    {t.response.metrics.latencyMs} ms
                  </span>
                  <span className="turn-metric-pill">
                    {t.response.metrics.inputTokens ?? "?"} → {t.response.metrics.outputTokens ?? "?"} tokens
                  </span>
                  <span className="turn-metric-pill">{formatUsd(t.response.metrics.costUsd)}</span>
                </div>

                <div className="feedback-row">
                  <span className="muted">¿Te sirvió?</span>
                  {t.feedback === undefined ? (
                    <>
                      <button
                        type="button"
                        className="secondary btn-sm"
                        disabled={t.feedbackBusy}
                        onClick={() => sendFeedback(t.id, true)}
                      >
                        <ThumbUpIcon size={14} />
                        Sí
                      </button>
                      <button
                        type="button"
                        className="secondary btn-sm"
                        disabled={t.feedbackBusy}
                        onClick={() => sendFeedback(t.id, false)}
                      >
                        <ThumbDownIcon size={14} />
                        No
                      </button>
                    </>
                  ) : (
                    <span className="feedback-done">
                      <CheckCircleIcon size={15} />
                      {t.feedback ? "Gracias: marcada como útil." : "Gracias: marcada como no útil."}
                    </span>
                  )}
                </div>
              </div>

              {t.feedbackError && (
                <div className="alert-error" role="alert">
                  <AlertIcon size={16} />
                  <span>{t.feedbackError}</span>
                </div>
              )}
            </>
          )}
        </article>
      ))}
    </div>
  );
}
