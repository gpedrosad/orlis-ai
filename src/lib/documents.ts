import type { Pool } from "pg";

export interface DocumentRow {
  id: string;
  title: string;
  source: "upload" | "webhook" | "sample";
  mimeType: string | null;
  charCount: number;
  chunkCount: number;
  createdAt: Date;
}

export async function listDocuments(pool: Pool, ownerEmail: string): Promise<DocumentRow[]> {
  const { rows } = await pool.query<{
    id: string;
    title: string;
    source: DocumentRow["source"];
    mime_type: string | null;
    char_count: number;
    chunk_count: number;
    created_at: Date;
  }>(
    `SELECT id, title, source, mime_type, char_count, chunk_count, created_at
       FROM documents WHERE owner_email = $1 ORDER BY created_at DESC`,
    [ownerEmail],
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    source: r.source,
    mimeType: r.mime_type,
    charCount: r.char_count,
    chunkCount: r.chunk_count,
    createdAt: r.created_at,
  }));
}

export async function deleteDocument(pool: Pool, ownerEmail: string, id: string): Promise<boolean> {
  const res = await pool.query("DELETE FROM documents WHERE id = $1 AND owner_email = $2", [id, ownerEmail]);
  return (res.rowCount ?? 0) > 0;
}
