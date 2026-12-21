-- Orlis: esquema inicial. Idempotente (se puede correr más de una vez).
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS documents (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_email  text NOT NULL,
  title        text NOT NULL,
  source       text NOT NULL DEFAULT 'upload' CHECK (source IN ('upload', 'webhook', 'sample')),
  mime_type    text,
  char_count   integer NOT NULL DEFAULT 0,
  chunk_count  integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS documents_owner_idx ON documents (owner_email, created_at DESC);

-- La dimensión (1536) debe coincidir con EMBEDDING_DIMENSIONS.
CREATE TABLE IF NOT EXISTS chunks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id  uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
  chunk_index  integer NOT NULL,
  page         integer,
  content      text NOT NULL,
  embedding    vector(1536) NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chunks_document_idx ON chunks (document_id);
CREATE INDEX IF NOT EXISTS chunks_embedding_hnsw ON chunks USING hnsw (embedding vector_cosine_ops);

-- Un registro por pregunta: costo, latencia, tokens y feedback reales.
CREATE TABLE IF NOT EXISTS query_logs (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email         text NOT NULL,
  question           text NOT NULL,
  answer             text NOT NULL,
  model              text NOT NULL,
  embedding_model    text NOT NULL,
  latency_ms         integer NOT NULL,
  retrieval_ms       integer NOT NULL,
  llm_ms             integer NOT NULL,
  input_tokens       integer,
  output_tokens      integer,
  cost_usd           numeric(12, 8),
  cost_source        text,
  citations          jsonb NOT NULL DEFAULT '[]'::jsonb,
  retrieved_chunks   integer NOT NULL DEFAULT 0,
  feedback_helpful   boolean,
  feedback_at        timestamptz,
  error              text,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS query_logs_user_idx ON query_logs (user_email, created_at DESC);

-- Protección contra replay del webhook: cada delivery id se acepta una sola vez.
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  delivery_id  text PRIMARY KEY,
  received_at  timestamptz NOT NULL DEFAULT now()
);
