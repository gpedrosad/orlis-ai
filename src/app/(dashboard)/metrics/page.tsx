import Link from "next/link";
import type { ReactNode } from "react";
import { currentUserEmail } from "@/auth";
import { formatDateTime, formatUsd } from "@/components/format";
import { AlertIcon, ChatIcon, MetricsIcon } from "@/components/Icons";
import { getPool, hasDatabase } from "@/lib/db";
import { formatDbPageError } from "@/lib/errors";
import { listQueryLogs, type RecentQuery } from "@/lib/metrics/repository";
import { summarize } from "@/lib/metrics/stats";

export const dynamic = "force-dynamic";

const ms = (v: number | null) => (v === null ? "—" : `${Math.round(v)} ms`);

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((part / total) * 100)));
}

export default async function MetricsPage() {
  const email = (await currentUserEmail())!;
  let rows: RecentQuery[] = [];
  let error: string | null = null;
  if (!hasDatabase()) error = "Falta configurar DATABASE_URL en el servidor.";
  else {
    try {
      rows = await listQueryLogs(getPool(), email);
    } catch (e) {
      console.error("[metrics:page] error al leer métricas", e);
      error = formatDbPageError(e, "las métricas");
    }
  }
  const s = summarize(rows);

  const retrievalMs = s.avgRetrievalMs ?? 0;
  const llmMs = s.avgLlmMs ?? 0;
  const latencySum = retrievalMs + llmMs;
  const totalTokens = s.tokens.input + s.tokens.output;
  const totalRated = s.feedback.helpful + s.feedback.notHelpful;

  return (
    <>
      <div className="page-header">
        <div className="page-header-copy">
          <span className="eyebrow">Observabilidad</span>
          <h1>Métricas</h1>
          <p className="muted">
            Datos reales registrados en cada pregunta que hiciste (tabla <code>query_logs</code>). No hay datos de
            ejemplo en esta página. Costo informado por OpenRouter; si no lo informa, se muestra como desconocido.
          </p>
        </div>
        <Link href="/chat" className="button secondary btn-sm">
          <ChatIcon size={15} />
          Ir al chat
        </Link>
      </div>

      {error && (
        <div className="alert-error" role="alert" style={{ marginBottom: 18 }}>
          <AlertIcon size={17} />
          <span>{error}</span>
        </div>
      )}

      {!error && s.count === 0 && (
        <div className="empty-state">
          <span className="empty-state-icon">
            <MetricsIcon size={24} />
          </span>
          <h2>Todavía no hay preguntas registradas.</h2>
          <p>
            Cuando consultes tus documentos desde el chat, aquí verás percentiles de latencia, tokens, costo real y
            calificaciones de utilidad.
          </p>
          <Link href="/chat" className="button btn-sm">
            <ChatIcon size={15} />
            Hacer una pregunta
          </Link>
        </div>
      )}

      {s.count > 0 && (
        <>
          <section className="stats" aria-label="Resumen">
            <Stat
              label="Preguntas"
              value={String(s.count)}
              hint={s.errors ? `${s.errors} con error` : "Sin errores registrados"}
            />

            <Stat
              label="Latencia p50"
              value={ms(s.latency.p50)}
              hint={`p95 ${ms(s.latency.p95)}`}
            />

            <Stat
              label="Latencia promedio"
              value={ms(s.latency.avg)}
              hint={`LLM ${ms(s.avgLlmMs)} · búsqueda ${ms(s.avgRetrievalMs)}`}
            >
              {latencySum > 0 && (
                <>
                  <div className="meter-track" aria-hidden="true">
                    <div className="meter-seg-secondary" style={{ width: `${pct(retrievalMs, latencySum)}%` }} />
                    <div className="meter-seg-primary" style={{ width: `${pct(llmMs, latencySum)}%` }} />
                  </div>
                  <div className="meter-legend">
                    <span>
                      <i className="legend-dot" style={{ background: "var(--cobalt)" }} />
                      Búsqueda {pct(retrievalMs, latencySum)}%
                    </span>
                    <span>
                      <i className="legend-dot" style={{ background: "var(--accent)" }} />
                      LLM {pct(llmMs, latencySum)}%
                    </span>
                  </div>
                </>
              )}
            </Stat>

            <Stat
              label="Costo total"
              value={formatUsd(s.cost.total)}
              hint={s.cost.unknown ? `${s.cost.unknown} sin costo informado` : "Informado por el proveedor"}
            />

            <Stat
              label="Costo por pregunta"
              value={formatUsd(s.cost.avgPerQuery)}
              hint={s.cost.withData ? `Calculado sobre ${s.cost.withData} con dato` : undefined}
            />

            <Stat
              label="Tokens entrada / salida"
              value={`${s.tokens.input.toLocaleString("es-AR")} / ${s.tokens.output.toLocaleString("es-AR")}`}
            >
              {totalTokens > 0 && (
                <>
                  <div className="meter-track" aria-hidden="true">
                    <div className="meter-seg-secondary" style={{ width: `${pct(s.tokens.input, totalTokens)}%` }} />
                    <div className="meter-seg-primary" style={{ width: `${pct(s.tokens.output, totalTokens)}%` }} />
                  </div>
                  <div className="meter-legend">
                    <span>
                      <i className="legend-dot" style={{ background: "var(--cobalt)" }} />
                      Entrada {pct(s.tokens.input, totalTokens)}%
                    </span>
                    <span>
                      <i className="legend-dot" style={{ background: "var(--accent)" }} />
                      Salida {pct(s.tokens.output, totalTokens)}%
                    </span>
                  </div>
                </>
              )}
            </Stat>

            <Stat
              label="Respuestas útiles"
              value={s.feedback.helpfulRate === null ? "—" : `${Math.round(s.feedback.helpfulRate * 100)}%`}
              hint={`${s.feedback.helpful} sí · ${s.feedback.notHelpful} no · ${s.feedback.none} sin calificar`}
            >
              {totalRated > 0 && (
                <div className="meter-track" aria-hidden="true">
                  <div className="meter-seg-ok" style={{ width: `${pct(s.feedback.helpful, totalRated)}%` }} />
                  <div className="meter-seg-bad" style={{ width: `${pct(s.feedback.notHelpful, totalRated)}%` }} />
                </div>
              )}
            </Stat>
          </section>

          <section className="card table-card" aria-label="Últimas preguntas">
            <div className="table-card-header">
              <h2>Últimas preguntas</h2>
              <span className="badge neutral">
                {Math.min(rows.length, 25)} de {rows.length}
              </span>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Pregunta</th>
                    <th>Modelo</th>
                    <th>Latencia</th>
                    <th>Tokens</th>
                    <th>Costo</th>
                    <th>¿Útil?</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 25).map((r) => (
                    <tr key={r.id}>
                      <td className="num-cell">{formatDateTime(r.createdAt)}</td>
                      <td className="query-question-cell">
                        <div>{r.question}</div>
                        {r.error && <div className="error" style={{ fontSize: "0.82rem", marginTop: 4 }}>Error: {r.error}</div>}
                      </td>
                      <td>
                        <span className="tech-pill">{r.model}</span>
                      </td>
                      <td className="num-cell">{ms(r.latencyMs)}</td>
                      <td className="num-cell">
                        {r.inputTokens ?? "?"} / {r.outputTokens ?? "?"}
                      </td>
                      <td className="num-cell">{formatUsd(r.costUsd)}</td>
                      <td>
                        {r.feedbackHelpful === null ? (
                          <span className="muted">—</span>
                        ) : r.feedbackHelpful ? (
                          <span className="badge ok">Sí</span>
                        ) : (
                          <span className="badge bad">No</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}

function Stat({
  label,
  value,
  hint,
  children,
}: {
  label: string;
  value: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {hint && <div className="hint">{hint}</div>}
      {children}
    </div>
  );
}
