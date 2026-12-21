export interface NewChunk {
  content: string;
  page: number | null;
  embedding: number[];
}

export interface NewDocument {
  ownerEmail: string;
  title: string;
  /** upload | webhook | sample (documentos de ejemplo, marcados en la UI) */
  source: "upload" | "webhook" | "sample";
  mimeType: string | null;
  charCount: number;
  chunks: NewChunk[];
}

export interface ScoredChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  page: number | null;
  content: string;
  /** Similitud coseno (1 = idéntico). */
  score: number;
}

export interface SearchOptions {
  k: number;
  documentIds?: string[];
}

/** Almacén vectorial intercambiable: pgvector en la app, memoria en evals/tests. */
export interface VectorStore {
  addDocument(doc: NewDocument): Promise<{ documentId: string; chunkCount: number }>;
  search(ownerEmail: string, embedding: number[], opts: SearchOptions): Promise<ScoredChunk[]>;
}
