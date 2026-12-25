import type { Pool } from "pg";
import { toVectorLiteral } from "@/lib/db";
import type { NewDocument, ScoredChunk, SearchOptions, VectorStore } from "./types";

/** Almacén sobre Postgres + pgvector (distancia coseno, índice HNSW). */
export class PgVectorStore implements VectorStore {
  constructor(private readonly pool: Pool) {}

  async addDocument(doc: NewDocument) {
    const client = await this.pool.connect();
    let broken = false;
    try {
      await client.query("BEGIN");
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO documents (owner_email, title, source, mime_type, char_count, chunk_count)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [doc.ownerEmail, doc.title, doc.source, doc.mimeType, doc.charCount, doc.chunks.length],
      );
      const documentId = rows[0].id;
      for (const [i, c] of doc.chunks.entries()) {
        await client.query(
          `INSERT INTO chunks (document_id, chunk_index, page, content, embedding)
           VALUES ($1, $2, $3, $4, $5::vector)`,
          [documentId, i, c.page, c.content, toVectorLiteral(c.embedding)],
        );
      }
      await client.query("COMMIT");
      return { documentId, chunkCount: doc.chunks.length };
    } catch (err) {
      // Si la conexión se cortó, el ROLLBACK también falla: importa el error original.
      await client.query("ROLLBACK").catch(() => {
        broken = true;
      });
      throw err;
    } finally {
      client.release(broken);
    }
  }

  async search(ownerEmail: string, embedding: number[], opts: SearchOptions): Promise<ScoredChunk[]> {
    const filterDocs = opts.documentIds?.length ? opts.documentIds : null;
    const { rows } = await this.pool.query<{
      id: string;
      document_id: string;
      title: string;
      chunk_index: number;
      page: number | null;
      content: string;
      score: number;
    }>(
      `SELECT c.id, c.document_id, d.title, c.chunk_index, c.page, c.content,
              1 - (c.embedding <=> $2::vector) AS score
         FROM chunks c
         JOIN documents d ON d.id = c.document_id
        WHERE d.owner_email = $1
          AND ($4::uuid[] IS NULL OR c.document_id = ANY($4::uuid[]))
        ORDER BY c.embedding <=> $2::vector
        LIMIT $3`,
      [ownerEmail, toVectorLiteral(embedding), opts.k, filterDocs],
    );
    return rows.map((r) => ({
      id: r.id,
      documentId: r.document_id,
      documentTitle: r.title,
      chunkIndex: r.chunk_index,
      page: r.page,
      content: r.content,
      score: Number(r.score),
    }));
  }
}
