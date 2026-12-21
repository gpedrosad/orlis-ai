# ADR 0002 · Postgres + pgvector como almacén vectorial

- Estado: aceptado
- Fecha: 2026-12-21

## Contexto
Necesitamos guardar documentos, fragmentos con embeddings, logs de preguntas (métricas) y entregas del webhook. El volumen esperado es chico/mediano.

## Decisión
- Una sola base **Postgres con la extensión pgvector**: datos relacionales y vectores juntos, con transacciones y `JOIN` para filtrar por dueño del documento en la misma consulta.
- Distancia coseno (`<=>`) con índice **HNSW** (`vector_cosine_ops`).
- Columna `vector(1536)`: coincide con `openai/text-embedding-3-small`. Cambiar de modelo de embeddings con otra dimensión requiere una migración y re-ingerir.
- Acceso con `pg` y SQL explícito (sin ORM): el esquema es chico y las consultas vectoriales son más claras en SQL.
- La interfaz `VectorStore` tiene una implementación en memoria para tests y evals, así la CI no necesita base (salvo el job de integración, que levanta `pgvector/pgvector:pg17`).

## Alternativas descartadas
- Base vectorial dedicada (Pinecone, Qdrant, etc.): otro servicio que operar y sincronizar con los datos relacionales, sin beneficio a esta escala.
- SQLite + extensión vectorial: más simple localmente, pero peor camino a producción multiusuario.
