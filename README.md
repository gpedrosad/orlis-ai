# Orlis

Agente de IA para **preguntarle cosas a tus documentos**: subís PDFs o textos, hacés preguntas y Orlis responde **citando la fuente** (documento, página y fragmento). RAG sobre Postgres + pgvector, con un modelo económico vía OpenRouter, métricas reales por pregunta y evals automatizados.

> Proyecto de portfolio. Los documentos de ejemplo (`evals/docs`) describen organizaciones y productos **ficticios**.

## Qué incluye

| Área | Implementación |
| --- | --- |
| App | Next.js 16 (App Router) + TypeScript, login con Google vía **Auth.js** (sesión JWT) |
| LLM | **OpenRouter**, por defecto `deepseek/deepseek-v4.1-flash` (configurable con `OPENROUTER_MODEL`). Modelos de Google bloqueados |
| Embeddings | Interfaz `EmbeddingProvider`: OpenRouter (`openai/text-embedding-3-small`, 1536 dims) o hashing local para CI |
| Base de datos | Postgres + **pgvector** (HNSW, distancia coseno) |
| Ingesta | Microservicio **Python/FastAPI** (pypdf) que extrae y trocea PDFs, con número de página |
| Métricas | Cada pregunta registra latencia (total / búsqueda / LLM), tokens de entrada y salida, costo y feedback sí/no. Página `/metrics` sobre esos registros reales |
| Evals | 13 preguntas con respuesta esperada sobre documentos propios; mide recuperación, respuesta y cita |
| Integraciones | **Webhook firmado** (HMAC-SHA256 + ventana de tiempo + anti-replay) y **servidor MCP** con `search_documents` |
| Calidad | Vitest, Playwright, ruff + pytest, CI en GitHub Actions sin secretos |
| Observabilidad | Sentry opcional (solo si existe `SENTRY_DSN`) |

## Arquitectura

```mermaid
flowchart LR
  U[Usuario] -->|Google OAuth| A[Next.js App Router<br/>Auth.js]
  S[Sistema externo] -->|POST firmado HMAC| W[/api/webhooks/ingest/]
  W --> I
  A -->|subir PDF / texto| I[Ingesta]
  I -->|PDF| X[Extractor FastAPI<br/>pypdf + chunking]
  X -->|chunks con página| I
  I -->|textos| E[EmbeddingProvider<br/>OpenRouter]
  I -->|documentos + vectores| DB[(Postgres + pgvector)]
  A -->|pregunta| R[RAG: embedding → top-k → prompt con fuentes numeradas]
  R --> DB
  R --> L[ChatProvider<br/>OpenRouter · deepseek-v4.1-flash]
  L -->|"respuesta con citas [n]"| R
  R -->|latencia, tokens, costo| Q[(query_logs)]
  A -->|feedback sí/no| Q
  M[/metrics/] --> Q
  C[Cliente MCP] -->|search_documents| P[Servidor MCP stdio] --> DB
```

Flujo de una pregunta:

1. Se calcula el embedding de la pregunta y se buscan los `RAG_TOP_K` (default 4) fragmentos más parecidos **del usuario logueado** (opcionalmente filtrados por `documentIds` desde el chat).
2. Los fragmentos se pasan numerados al LLM con instrucciones estrictas de citar `[n]`, respetar cifras/datos textuales, no inventar y responder sin citas si la pregunta queda fuera de alcance ([ADR 0004](docs/adr/0004-estrategia-de-citas.md)).
3. Las citas se validan contra los fragmentos reales: las referencias fuera de rango se descartan, se limpian del texto de respuesta y se informan aparte (`invalidCitations`). En la UI cada cita muestra documento, página, fragmento, similitud y permite expandir el fragmento completo.
4. Se guarda en `query_logs`: latencias medidas, tokens y costo informados por OpenRouter (`usage.cost`). Si el proveedor no informa el costo y no hay precios configurados, queda **desconocido**: no se estima. Las consultas fallidas también se registran para medir la tasa de error real.

## Estructura

```
src/
  app/                 páginas (landing, chat, documentos, métricas) y rutas API
  auth.ts              Auth.js + Google
  instrumentation.ts   Sentry opcional
  lib/
    llm/               ChatProvider: OpenRouter y mock determinístico
    embeddings/        EmbeddingProvider: OpenRouter y hashing local
    store/             VectorStore: pgvector y memoria
    rag/               chunker, prompt, citas (validación/limpieza), pipeline askQuestion
    ingest/            ingesta, validación compartida y cliente del extractor
    errors.ts          clasificación de errores de proveedores, extractor y DB
    metrics/           registro y agregación de métricas
    webhook/           firma HMAC y handler
    evals/             scoring de evals
services/extractor/    microservicio FastAPI (Dockerfile, tests pytest)
mcp/server.ts          servidor MCP (stdio)
evals/                 dataset.json, documentos ficticios y runner
db/migrations/         SQL (pgvector, tablas, índices)
tests/                 unit (Vitest), integration (pgvector), e2e (Playwright)
docs/adr/              decisiones de arquitectura
```

## Cómo correrlo

### Con Docker (recomendado)

```bash
cp .env.example .env    # completar: AUTH_SECRET, AUTH_GOOGLE_ID/SECRET, OPENROUTER_API_KEY
docker compose up --build
# app: http://localhost:3000 · extractor: http://localhost:8000/health · db: localhost:5432
```

La base aplica `db/migrations` automáticamente la primera vez. En Google Cloud Console, el OAuth client necesita el redirect `http://localhost:3000/api/auth/callback/google`.

### Local, sin Docker para la app

```bash
npm ci
docker compose up -d db extractor
export DATABASE_URL=postgres://orlis:orlis@localhost:5432/orlis EXTRACTOR_URL=http://localhost:8000
npm run db:migrate
npm run dev
```

Para probar sin gastar: `LLM_PROVIDER=mock EMBEDDING_PROVIDER=hash` (respuestas extractivas determinísticas, costo 0, el modelo figura como `mock-extractive` en las métricas).

Estado: `GET /api/health` hace un `SELECT 1` con un plazo de 2 s. Responde 200 con `db: "ok"`, o 503 con `db: "unreachable"`, `"timeout"` o `"not_configured"`. Como depende de la base, conviene usarlo para monitoreo y no para reiniciar la app.

Documentos de ejemplo (marcados en la UI como **documento de ejemplo**): `npm run seed:docs -- tu-email@gmail.com`. No existe seed de métricas: solo se muestran preguntas reales.

### Variables de entorno

Ver [`.env.example`](.env.example) (solo nombres, sin valores). Las principales:

| Variable | Uso |
| --- | --- |
| `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Auth.js + Google OAuth |
| `DATABASE_URL` | Postgres con pgvector |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | LLM y embeddings |
| `LLM_PROVIDER` / `EMBEDDING_PROVIDER` | `mock` / `hash` para modo local sin red |
| `EXTRACTOR_URL`, `EXTRACTOR_API_KEY` | microservicio Python |
| `WEBHOOK_SECRET` | habilita el webhook de ingesta |
| `SENTRY_DSN` | activa Sentry (opcional) |

## Evals

```bash
npm run eval:mock   # LLM simulado + embeddings locales: sin red ni key (lo corre la CI)
npm run eval        # modelo real vía OpenRouter: mide aciertos, costo y latencia
```

Cada caso de `evals/dataset.json` (13 preguntas sobre 3 documentos ficticios en `evals/docs`) se evalúa en tres ejes: **recuperación** (¿se recuperó el documento correcto?), **respuesta** (¿contiene el dato esperado?) y **cita** (¿citó el documento correcto?). Las preguntas fuera de alcance deben responderse sin citas. El script falla si la tasa de aciertos queda bajo `EVAL_MIN_PASS_RATE` (default 0.8) y escribe el detalle en `evals/report.json` (ignorado en `.gitignore`).

### Estado de los resultados de evals

| Modo | Modelo / Embeddings | Estado en el repo | Qué mide |
| --- | --- | --- | --- |
| **Real** (`npm run eval`) | `deepseek/deepseek-v4.1-flash` + `openai/text-embedding-3-small` vía OpenRouter | **Sin resultados guardados en el repositorio.** La CI corre sin secretos y `evals/report.json` no se versiona; hay que correr `npm run eval` con `OPENROUTER_API_KEY` para obtener métricas reales del modelo. | Calidad real del LLM y embeddings (aciertos, fidelidad de citas, latencia y costo en USD). |
| **Simulado** (`npm run eval:mock`) | `mock-extractive` + `local-hash-bow` | **Verificado (`13/13` OK — 100% recuperación, respuesta y citas)** en cada corrida de CI y local sin red. | Integridad del pipeline RAG (troceo, búsqueda vectorial, armado de prompt, validación de citas, manejo fuera de alcance y scoring). **No mide la calidad del LLM real.** |

## Tests y CI

```bash
npm run lint && npm run typecheck && npm test
npm run test:integration   # requiere DATABASE_URL con pgvector
npm run test:e2e           # requiere `npm run build` antes
cd services/extractor && pip install -r requirements-dev.txt && ruff check . && pytest
```

`.github/workflows/ci.yml` corre en cada push, **sin secretos**:

- `node`: lint, typecheck, Vitest y evals simulados.
- `python`: ruff + pytest del extractor (genera PDFs reales en memoria).
- `integration-db`: migraciones y tests contra `pgvector/pgvector:pg17`.
- `e2e`: `next build` + Playwright (landing, protección de rutas, API sin sesión). Usa valores ficticios para Auth.js.
- `docker`: `docker compose build` de la app y el extractor.

## Webhook de ingesta

```
POST /api/webhooks/ingest
x-orlis-timestamp: <unix segundos>
x-orlis-delivery-id: <id único>
x-orlis-signature: sha256=HMAC_SHA256(WEBHOOK_SECRET, "<timestamp>.<cuerpo>")

{ "ownerEmail": "ana@example.com", "title": "Notas", "text": "..." }
  o bien { ..., "contentBase64": "<pdf>", "mimeType": "application/pdf" }
```

Rechaza firmas inválidas (401), timestamps fuera de ventana (401), delivery ids repetidos (409) y payloads inválidos (400). Si la ingesta falla, se puede reintentar con el mismo delivery id. Ejemplo: `WEBHOOK_SECRET=... npm run webhook:send -- http://localhost:3000 ana@example.com ./notas.md`. Detalle en [ADR 0005](docs/adr/0005-webhook-firmado.md).

## Servidor MCP

```bash
MCP_OWNER_EMAIL=ana@example.com DATABASE_URL=... OPENROUTER_API_KEY=... npm run mcp
```

Expone por stdio la herramienta `search_documents(query, k?)`, que devuelve los fragmentos más relevantes con documento, página y similitud. El dueño de los documentos se fija por entorno, no por el cliente.

## Decisiones

- [0001 · OpenRouter con un modelo barato](docs/adr/0001-openrouter-modelo-barato.md)
- [0002 · Postgres + pgvector](docs/adr/0002-postgres-pgvector.md)
- [0003 · Microservicio Python para PDFs](docs/adr/0003-servicio-python-extraccion.md)
- [0004 · Estrategia de citas](docs/adr/0004-estrategia-de-citas.md)
- [0005 · Webhook firmado](docs/adr/0005-webhook-firmado.md)

## Límites conocidos (v1)

- Sin OCR: los PDFs escaneados sin capa de texto se rechazan con un mensaje claro.
- Respuestas sin streaming.
- Cambiar a un modelo de embeddings con otra dimensión requiere migrar la columna `vector(1536)` y re-ingerir.
- Sentry se inicializa solo del lado servidor.
