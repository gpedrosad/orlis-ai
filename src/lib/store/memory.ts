import { randomUUID } from "node:crypto";
import type { NewDocument, ScoredChunk, SearchOptions, VectorStore } from "./types";

interface Row {
  id: string;
  documentId: string;
  documentTitle: string;
  ownerEmail: string;
  chunkIndex: number;
  page: number | null;
  content: string;
  embedding: number[];
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na === 0 || nb === 0 ? 0 : dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/** Búsqueda exacta por fuerza bruta. Suficiente para evals y tests. */
export class InMemoryVectorStore implements VectorStore {
  private rows: Row[] = [];

  async addDocument(doc: NewDocument) {
    const documentId = randomUUID();
    doc.chunks.forEach((c, i) =>
      this.rows.push({
        id: randomUUID(),
        documentId,
        documentTitle: doc.title,
        ownerEmail: doc.ownerEmail,
        chunkIndex: i,
        page: c.page,
        content: c.content,
        embedding: c.embedding,
      }),
    );
    return { documentId, chunkCount: doc.chunks.length };
  }

  async search(ownerEmail: string, embedding: number[], opts: SearchOptions): Promise<ScoredChunk[]> {
    return this.rows
      .filter((r) => r.ownerEmail === ownerEmail)
      .filter((r) => !opts.documentIds?.length || opts.documentIds.includes(r.documentId))
      .map((r) => ({
        id: r.id,
        documentId: r.documentId,
        documentTitle: r.documentTitle,
        chunkIndex: r.chunkIndex,
        page: r.page,
        content: r.content,
        score: cosine(embedding, r.embedding),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, opts.k);
  }
}
