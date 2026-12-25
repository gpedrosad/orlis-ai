/**
 * Integración real contra Postgres + pgvector. Solo corre si hay DATABASE_URL
 * (en CI: job `integration-db` con el contenedor pgvector/pgvector).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool, getPool } from "@/lib/db";
import { HashEmbeddingProvider } from "@/lib/embeddings";
import { ingestDocument } from "@/lib/ingest/ingest";
import { MockChatProvider } from "@/lib/llm";
import { listQueryLogs, recordQuery, saveFeedback } from "@/lib/metrics/repository";
import { summarize } from "@/lib/metrics/stats";
import { askQuestion } from "@/lib/rag/answer";
import { PgVectorStore } from "@/lib/store/pgvector";
import { migrate } from "../../scripts/migrate";

const OWNER = `it-${Date.now()}@orlis.test`;

describe.skipIf(!process.env.DATABASE_URL)("Postgres + pgvector", () => {
  beforeAll(async () => {
    await migrate();
    await migrate(); // idempotente
  });
  afterAll(async () => {
    await getPool().query("DELETE FROM documents WHERE owner_email = $1", [OWNER]);
    await getPool().query("DELETE FROM query_logs WHERE user_email = $1", [OWNER]);
    await closePool();
  });

  it("ingiere, busca por similitud, responde y registra métricas reales", async () => {
    const store = new PgVectorStore(getPool());
    const embedder = new HashEmbeddingProvider(1536);
    const llm = new MockChatProvider();
    const enc = (s: string) => new TextEncoder().encode(s);

    await ingestDocument(
      { store, embedder },
      {
        ownerEmail: OWNER,
        title: "Ficha",
        source: "upload",
        filename: "ficha.md",
        mimeType: "text/markdown",
        data: enc("La garantía del equipo es de 24 meses desde la compra."),
      },
    );
    await ingestDocument(
      { store, embedder },
      {
        ownerEmail: OWNER,
        title: "Recetas",
        source: "upload",
        filename: "recetas.md",
        mimeType: "text/markdown",
        data: enc("La masa de pizza leuda durante dos horas."),
      },
    );

    const question = "¿Cuál es la garantía del equipo?";
    const r = await askQuestion({ store, embedder, llm }, { ownerEmail: OWNER, question, k: 2 });
    expect(r.sources[0].documentTitle).toBe("Ficha");
    expect(r.answer).toContain("24 meses");
    expect(r.citations[0].documentTitle).toBe("Ficha");

    const id = await recordQuery(getPool(), OWNER, question, r);
    expect(await saveFeedback(getPool(), OWNER, id, true)).toBe(true);
    expect(await saveFeedback(getPool(), "otro@orlis.test", id, false)).toBe(false);

    const logs = await listQueryLogs(getPool(), OWNER);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ id, feedbackHelpful: true, costUsd: 0, model: "mock-extractive" });
    expect(summarize(logs).feedback.helpfulRate).toBe(1);
  });

  it("guarda texto con NUL y registra citas cuyo recorte cae sobre un emoji", async () => {
    const store = new PgVectorStore(getPool());
    const embedder = new HashEmbeddingProvider(1536);
    const text = `Resolución\0 ${"a".repeat(265)}😀 ${"b".repeat(100)}`;
    const { documentId } = await ingestDocument(
      { store, embedder },
      {
        ownerEmail: OWNER,
        title: "Bordes",
        source: "upload",
        filename: "bordes.txt",
        mimeType: "text/plain",
        data: new TextEncoder().encode(text),
      },
    );
    const question = "¿Qué dice la resolución?";
    const r = await askQuestion(
      { store, embedder, llm: new MockChatProvider() },
      { ownerEmail: OWNER, question, documentIds: [documentId] },
    );
    expect(r.citations[0].snippet).toBe(`Resolución ${"a".repeat(265)}...`);
    await expect(recordQuery(getPool(), OWNER, question, r)).resolves.toBeTruthy();
  });

  it("el webhook no acepta el mismo delivery id dos veces", async () => {
    const id = `it-delivery-${Date.now()}`;
    const insert = () =>
      getPool().query("INSERT INTO webhook_deliveries (delivery_id) VALUES ($1) ON CONFLICT DO NOTHING", [id]);
    expect((await insert()).rowCount).toBe(1);
    expect((await insert()).rowCount).toBe(0);
    await getPool().query("DELETE FROM webhook_deliveries WHERE delivery_id = $1", [id]);
  });
});
