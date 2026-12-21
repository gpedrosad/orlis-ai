# ADR 0001 · OpenRouter con un modelo barato por defecto

- Estado: aceptado
- Fecha: 2026-12-21

## Contexto
Orlis responde preguntas sobre documentos del usuario. La tarea es acotada: leer 4 fragmentos y redactar una respuesta corta con citas. No hace falta un modelo de frontera, y el costo por pregunta es una métrica que se muestra en la app.

## Decisión
- El LLM se consume vía **OpenRouter** (API compatible con OpenAI, un solo proveedor de facturación, cambio de modelo con una variable).
- Modelo por defecto: **`deepseek/deepseek-v4.1-flash`**, configurable con `OPENROUTER_MODEL`.
- **No se usan modelos de Google** (Gemini): `assertAllowedModel` rechaza `google/*` y nombres que contengan `gemini`, tanto para chat como para embeddings.
- El costo se toma de `usage.cost` que informa OpenRouter (se pide con `usage: { include: true }`). Si no viene, se calcula con `LLM_PRICE_*_PER_MTOK` si están configurados; si no, se guarda `NULL` y la UI dice "desconocido". **Nunca se estima un costo inventado.**
- El cliente es un `fetch` mínimo detrás de la interfaz `ChatProvider`; hay una implementación `MockChatProvider` determinística para CI y evals.

## Consecuencias
- Cambiar de modelo no requiere código. Comparar modelos = correr `npm run eval` con otro `OPENROUTER_MODEL`.
- Dependemos de la disponibilidad de OpenRouter; mitigable apuntando `OPENROUTER_BASE_URL` a otro endpoint compatible.
