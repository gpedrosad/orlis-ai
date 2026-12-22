"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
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

interface Citation {
  n: number;
  documentTitle: string;
  page: number | null;
  chunkIndex: number;
  snippet: string;
}

interface AskResponse {
  queryId: string;
  answer: string;
  citations: Citation[];
  metrics: {
    model: string;
    latencyMs: number;
    inputTokens: number | null;
    outputTokens: number | null;
    costUsd: number | null;
  };
}

interface Turn {
  id: number;
  question: string;
  response?: AskResponse;
  error?: string;
  feedback?: boolean;
}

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
  if (citations.length === 0) return answer;
  const validNums = new Set(citations.map((c) => c.n));
  const parts = answer.split(/(\[\d+\])/g);

  return parts.map((part, idx) => {
    const match = /^\[(\d+)\]$/.exec(part);
    if (!match) return <Fragment key={idx}>{part}</Fragment>;
    const num = Number(match[1]);
    if (!validNums.has(num)) return <Fragment key={idx}>{part}</Fragment>;
    return (
      <button
        key={idx}
        type="button"
        className="inline-cite-btn"
        onClick={() => onSelectCitation(num)}
        aria-label={`Ver fuente ${num}`}
      >
        [{num}]
      </button>
    );
  });
}

export function ChatPanel() {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loading, setLoading] = useState(false);
  const [highlightedCite, setHighlightedCite] = useState<{ turnId: number; n: number } | null>(null);

  async function submitQuestion() {
    const q = question.trim();
    if (q.length < 3 || loading) return;
    setLoading(true);
    setQuestion("");
    const nextId = Date.now();
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      setTurns((t) => [
        { id: nextId, question: q, ...(res.ok ? { response: data } : { error: data.error ?? "Error" }) },
        ...t,
      ]);
    } catch {
      setTurns((t) => [{ id: nextId, question: q, error: "Error de red" }, ...t]);
    } finally {
      setLoading(false);
    }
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

  async function sendFeedback(index: number, helpful: boolean) {
    const turn = turns[index];
    if (!turn?.response || turn.feedback !== undefined) return;
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queryId: turn.response.queryId, helpful }),
      });
      if (res.ok) setTurns((t) => t.map((x, i) => (i === index ? { ...x, feedback: helpful } : x)));
    } catch {
      // Fallo de red silencioso: permite reintentar.
    }
  }

  function focusCitation(turnId: number, n: number) {
    setHighlightedCite({ turnId, n });
    const el = document.getElementById(`cite-${turnId}-${n}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  const canSend = question.trim().length >= 3 && !loading;

  return (
    <div className="chat-stack">
      <form onSubmit={onSubmit} className="chat-composer">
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
          placeholder="¿Qué información necesitás buscar en tus documentos?"
        />

        <div className="chat-composer-footer">
          <span className="chat-hint">
            {question.trim().length > 0 && question.trim().length < 3
              ? "Escribí al menos 3 caracteres para preguntar."
              : "Atajo: Ctrl / ⌘ + Enter para enviar."}
          </span>
          <button type="submit" disabled={!canSend}>
            {loading ? (
              <>
                <span className="spinner" aria-hidden="true" />
                Pensando…
              </>
            ) : (
              <>
                <SendIcon size={15} />
                Preguntar
              </>
            )}
          </button>
        </div>

        {turns.length === 0 && (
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

      {!loading && turns.length === 0 && (
        <div className="empty-state">
          <span className="empty-state-icon">
            <ChatIcon size={24} />
          </span>
          <h2>Todavía no hiciste preguntas en esta sesión</h2>
          <p>
            Escribí una consulta arriba para buscar en tus documentos subidos. Si aún no cargaste archivos, podés subir
            PDFs, <code>.txt</code> o <code>.md</code> desde Documentos.
          </p>
          <Link href="/documents" className="button secondary btn-sm">
            <FileTextIcon size={15} />
            Ir a Documentos
          </Link>
        </div>
      )}

      {turns.map((t, i) => (
        <article key={t.id} className="card turn-card">
          <div className="turn-question-box">
            <span className="turn-question-badge">Pregunta</span>
            <p className="turn-question-text">{t.question}</p>
          </div>

          {t.error && (
            <div className="alert-error" role="alert">
              <AlertIcon size={17} />
              <span>{t.error}</span>
            </div>
          )}

          {t.response && (
            <>
              <p className="answer">
                {renderAnswerWithCitations(t.response.answer, t.response.citations, (n) => focusCitation(t.id, n))}
              </p>

              {t.response.citations.length > 0 && (
                <section className="citations-section" aria-label="Fuentes citadas">
                  <h2 className="citations-heading">
                    <QuoteIcon size={15} />
                    Fuentes citadas ({t.response.citations.length})
                  </h2>
                  <ol className="citations">
                    {t.response.citations.map((c) => {
                      const isHighlighted = highlightedCite?.turnId === t.id && highlightedCite.n === c.n;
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
                          </div>
                          <div className="citation-meta">
                            {c.page ? `pág. ${c.page} · ` : ""}fragmento {c.chunkIndex + 1}
                          </div>
                          <blockquote className="citation-snippet">{c.snippet}</blockquote>
                        </li>
                      );
                    })}
                  </ol>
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
                        onClick={() => sendFeedback(i, true)}
                      >
                        <ThumbUpIcon size={14} />
                        Sí
                      </button>
                      <button
                        type="button"
                        className="secondary btn-sm"
                        onClick={() => sendFeedback(i, false)}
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
            </>
          )}
        </article>
      ))}
    </div>
  );
}
