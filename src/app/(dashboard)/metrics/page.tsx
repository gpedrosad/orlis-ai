import { currentUserEmail } from "@/auth";
import { formatUsd } from "@/components/format";
import { getPool, hasDatabase } from "@/lib/db";
import { listQueryLogs, type RecentQuery } from "@/lib/metrics/repository";
import { summarize } from "@/lib/metrics/stats";

export const dynamic = "force-dynamic";

const ms = (v: number | null) => (v === null ? "—" : `${Math.round(v)} ms`);

export default async function MetricsPage() {
  const email = (await currentUserEmail())!;
  let rows: RecentQuery[] = [];
  let error: string | null = null;
  if (!hasDatabase()) error = "Falta configurar DATABASE_URL.";
  else {
    try {
      rows = await listQueryLogs(getPool(), email);
    } catch (e) {
      error = e instanceof Error ? e.message : "Error al leer métricas";
    }
  }
  const s = summarize(rows);

  return (
    <>
      <h1>Métricas</h1>
      <p className="muted">
        Datos reales registrados en cada pregunta que hiciste (tabla <code>query_logs</code>). No hay datos de
        ejemplo en esta página. Costo informado por OpenRouter; si no lo informa, se muestra como desconocido.
      </p>
      {error && <p className="error">{error}</p>}
      {!error && s.count === 0 && <p className="notice">Todavía no hay preguntas registradas.</p>}

      {s.count > 0 && (
        <>
          <section className="stats" aria-label="Resumen">
            <Stat label="Preguntas" value={String(s.count)} hint={s.errors ? `${s.errors} con error` : undefined} />
            <Stat label="Latencia p50" value={ms(s.latency.p50)} hint={`p95 ${ms(s.latency.p95)}`} />
            <Stat label="Latencia promedio" value={ms(s.latency.avg)} hint={`LLM ${ms(s.avgLlmMs)} · búsqueda ${ms(s.avgRetrievalMs)}`} />
            <Stat
              label="Costo total"
              value={formatUsd(s.cost.total)}
              hint={s.cost.unknown ? `${s.cost.unknown} sin costo informado` : undefined}
            />
            <Stat label="Costo por pregunta" value={formatUsd(s.cost.avgPerQuery)} />
            <Stat label="Tokens entrada / salida" value={`${s.tokens.input} / ${s.tokens.output}`} />
            <Stat
              label="Respuestas útiles"
              value={s.feedback.helpfulRate === null ? "—" : `${Math.round(s.feedback.helpfulRate * 100)}%`}
              hint={`${s.feedback.helpful} sí · ${s.feedback.notHelpful} no · ${s.feedback.none} sin calificar`}
            />
          </section>

          <div className="card">
            <h2>Últimas preguntas</h2>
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
                    <td>{r.createdAt.toLocaleString("es-AR")}</td>
                    <td>
                      {r.question}
                      {r.error && <div className="error">Error: {r.error}</div>}
                    </td>
                    <td>{r.model}</td>
                    <td>{ms(r.latencyMs)}</td>
                    <td>
                      {r.inputTokens ?? "?"} / {r.outputTokens ?? "?"}
                    </td>
                    <td>{formatUsd(r.costUsd)}</td>
                    <td>{r.feedbackHelpful === null ? "—" : r.feedbackHelpful ? "Sí" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {hint && <div className="muted">{hint}</div>}
    </div>
  );
}
