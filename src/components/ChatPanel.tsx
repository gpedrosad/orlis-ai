"use client";

import { useState } from "react";
import { formatUsd } from "./format";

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
  question: string;
  response?: AskResponse;
  error?: string;
  feedback?: boolean;
}

export function ChatPanel() {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loading, setLoading] = useState(false);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (q.length < 3 || loading) return;
    setLoading(true);
    setQuestion("");
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      setTurns((t) => [{ question: q, ...(res.ok ? { response: data } : { error: data.error ?? "Error" }) }, ...t]);
    } catch {
      setTurns((t) => [{ question: q, error: "Error de red" }, ...t]);
    } finally {
      setLoading(false);
    }
  }

  async function sendFeedback(index: number, helpful: boolean) {
    const turn = turns[index];
    if (!turn.response || turn.feedback !== undefined) return;
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ queryId: turn.response.queryId, helpful }),
    });
    if (res.ok) setTurns((t) => t.map((x, i) => (i === index ? { ...x, feedback: helpful } : x)));
  }

  return (
    <div>
      <form onSubmit={ask} className="card">
        <label htmlFor="q">Tu pregunta</label>
        <textarea
          id="q"
          rows={3}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="¿Cuántos días de vacaciones corresponden el primer año?"
        />
        <div className="row" style={{ marginTop: 8 }}>
          <button type="submit" disabled={loading}>
            {loading ? "Pensando…" : "Preguntar"}
          </button>
        </div>
      </form>

      {turns.map((t, i) => (
        <article key={turns.length - i} className="card">
          <p>
            <strong>{t.question}</strong>
          </p>
          {t.error && <p className="error">{t.error}</p>}
          {t.response && (
            <>
              <p className="answer">{t.response.answer}</p>
              {t.response.citations.length > 0 && (
                <ol className="citations">
                  {t.response.citations.map((c) => (
                    <li key={c.n} value={c.n}>
                      <strong>{c.documentTitle}</strong>
                      {c.page ? ` · pág. ${c.page}` : ""} · fragmento {c.chunkIndex + 1}
                      <div className="muted">{c.snippet}</div>
                    </li>
                  ))}
                </ol>
              )}
              <p className="muted">
                {t.response.metrics.model} · {t.response.metrics.latencyMs} ms ·{" "}
                {t.response.metrics.inputTokens ?? "?"} → {t.response.metrics.outputTokens ?? "?"} tokens ·{" "}
                {formatUsd(t.response.metrics.costUsd)}
              </p>
              <div className="row">
                <span className="muted">¿Te sirvió?</span>
                {t.feedback === undefined ? (
                  <>
                    <button className="secondary" onClick={() => sendFeedback(i, true)}>
                      Sí
                    </button>
                    <button className="secondary" onClick={() => sendFeedback(i, false)}>
                      No
                    </button>
                  </>
                ) : (
                  <span>{t.feedback ? "Gracias: marcada como útil." : "Gracias: marcada como no útil."}</span>
                )}
              </div>
            </>
          )}
        </article>
      ))}
    </div>
  );
}
