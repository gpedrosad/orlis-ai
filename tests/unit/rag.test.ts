import { describe, expect, it } from "vitest";
import { HashEmbeddingProvider } from "@/lib/embeddings";
import { ingestDocument, IngestError } from "@/lib/ingest/ingest";
import { MOCK_NO_ANSWER, MockChatProvider, type ChatProvider } from "@/lib/llm";
import { askQuestion, NO_DOCUMENTS_ANSWER, NO_MATCHING_DOCUMENTS_ANSWER } from "@/lib/rag/answer";
import { InMemoryVectorStore } from "@/lib/store/memory";

const enc = (s: string) => new TextEncoder().encode(s);
const OWNER = "ana@example.com";

async function setup() {
  const store = new InMemoryVectorStore();
  const embedder = new HashEmbeddingProvider(512);
  const llm = new MockChatProvider();
  await ingestDocument(
    { store, embedder },
    {
      ownerEmail: OWNER,
      title: "Política de viajes",
      source: "upload",
      filename: "viajes.md",
      mimeType: "text/markdown",
      data: enc("# Viajes\n\nLos viáticos diarios son de 80 dólares. Los pasajes se compran con 15 días de anticipación."),
    },
  );
  await ingestDocument(
    { store, embedder },
    {
      ownerEmail: "otra@example.com",
      title: "Documento ajeno",
      source: "upload",
      filename: "x.txt",
      mimeType: "text/plain",
      data: enc("Los viáticos diarios son de 999 dólares."),
    },
  );
  return { store, embedder, llm };
}

describe("pipeline RAG (modo simulado)", () => {
  it("responde citando la fuente y mide latencia, tokens y costo", async () => {
    const deps = await setup();
    let t = 0;
    const r = await askQuestion({ ...deps, now: () => (t += 10) }, { ownerEmail: OWNER, question: "¿De cuánto son los viáticos diarios?" });
    expect(r.answer).toContain("80 dólares");
    expect(r.citations).toHaveLength(1);
    expect(r.citations[0].documentTitle).toBe("Política de viajes");
    expect(r.latencyMs).toBe(20);
    expect(r.retrievalMs).toBe(10);
    expect(r.llmMs).toBe(10);
    expect(r.inputTokens).toBeGreaterThan(0);
    expect(r.costUsd).toBe(0);
    expect(r.truncated).toBe(false);
  });

  it("informa si el modelo cortó la respuesta por límite de tokens", async () => {
    const deps = await setup();
    const llm: ChatProvider = {
      id: "cortado",
      model: "cortado",
      chat: async () => ({
        text: "La única información disponible indica",
        model: "cortado",
        inputTokens: 1,
        outputTokens: 600,
        costUsd: 0,
        costSource: "provider",
        truncated: true,
      }),
    };
    const r = await askQuestion({ ...deps, llm }, { ownerEmail: OWNER, question: "¿De cuánto son los viáticos diarios?" });
    expect(r.truncated).toBe(true);
  });

  it("no mezcla documentos de otros usuarios", async () => {
    const deps = await setup();
    const r = await askQuestion(deps, { ownerEmail: OWNER, question: "¿De cuánto son los viáticos diarios?", k: 10 });
    expect(r.sources.every((s) => s.documentTitle !== "Documento ajeno")).toBe(true);
  });

  it("sin documentos no llama al LLM y distingue filtro de documentos vacío", async () => {
    const deps = await setup();
    const r = await askQuestion(deps, { ownerEmail: "nadie@example.com", question: "¿Algo?" });
    expect(r.answer).toBe(NO_DOCUMENTS_ANSWER);
    expect(r.llmMs).toBe(0);

    const filtered = await askQuestion(deps, {
      ownerEmail: OWNER,
      question: "¿Viáticos?",
      documentIds: ["00000000-0000-4000-8000-000000000000"],
    });
    expect(filtered.answer).toBe(NO_MATCHING_DOCUMENTS_ANSWER);
    expect(filtered.llmMs).toBe(0);
  });

  it("limpia citas inválidas de la respuesta final y las reporta en invalidCitations", async () => {
    const { store, embedder } = await setup();
    const hallucinatingLlm: ChatProvider = {
      id: "stub",
      model: "stub-model",
      async chat() {
        return {
          text: "Los viáticos son de 80 dólares [1] y existe una regla extra [9].",
          model: "stub-model",
          inputTokens: 10,
          outputTokens: 10,
          costUsd: 0,
          costSource: "mock",
        };
      },
    };
    const r = await askQuestion(
      { store, embedder, llm: hallucinatingLlm },
      { ownerEmail: OWNER, question: "¿Viáticos?" },
    );
    expect(r.answer).toBe("Los viáticos son de 80 dólares [1] y existe una regla extra.");
    expect(r.citations).toHaveLength(1);
    expect(r.citations[0].n).toBe(1);
    expect(r.invalidCitations).toEqual([9]);
  });

  it("si no hay información relevante, no inventa ni cita", async () => {
    const deps = await setup();
    const r = await askQuestion(deps, { ownerEmail: OWNER, question: "¿Cuál es la capital de Mongolia?" });
    expect(r.answer).toBe(MOCK_NO_ANSWER);
    expect(r.citations).toEqual([]);
  });

  it("los PDFs requieren el extractor y los tipos desconocidos se rechazan", async () => {
    const { store, embedder } = await setup();
    const base = { ownerEmail: OWNER, title: "x", source: "upload" as const, data: enc("%PDF-1.4") };
    await expect(ingestDocument({ store, embedder }, { ...base, filename: "a.pdf", mimeType: "application/pdf" })).rejects.toBeInstanceOf(IngestError);
    await expect(ingestDocument({ store, embedder }, { ...base, filename: "a.png", mimeType: "image/png" })).rejects.toBeInstanceOf(IngestError);
  });

  it("con extractor configurado, usa sus chunks (con página)", async () => {
    const { store, embedder } = await setup();
    const fetchImpl = (async () =>
      Response.json({ pages: 1, char_count: 20, chunks: [{ index: 0, text: "Texto del PDF.", page: 1 }] })) as typeof fetch;
    const r = await ingestDocument(
      { store, embedder, extractor: { url: "http://extractor:8000" }, fetchImpl },
      { ownerEmail: OWNER, title: "PDF", source: "upload", filename: "a.pdf", mimeType: "application/pdf", data: enc("%PDF-1.4") },
    );
    expect(r.chunkCount).toBe(1);
  });
});
