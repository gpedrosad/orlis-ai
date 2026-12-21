# ADR 0003 · Microservicio Python para extraer y trocear PDFs

- Estado: aceptado
- Fecha: 2026-12-21

## Contexto
Extraer texto de PDFs es la parte más frágil de la ingesta. El ecosistema Python (pypdf, y si hiciera falta pdfplumber, OCR, etc.) es más maduro que el de Node para esto.

## Decisión
- Servicio **FastAPI** mínimo en `services/extractor` con `POST /extract`: recibe el archivo y devuelve chunks con número de página.
- **pypdf** (Python puro, sin dependencias nativas) para la extracción; el troceo es por página, respetando párrafos y oraciones, con solapamiento.
- El mismo algoritmo de troceo existe en TypeScript (`src/lib/rag/chunker.ts`) para texto plano cuando no hay extractor configurado (tests, evals, CI). Si `EXTRACTOR_URL` está definido, **todo** pasa por el servicio Python.
- Autenticación opcional por `x-api-key` (`EXTRACTOR_API_KEY`); en docker-compose el servicio queda en la red interna.

## Consecuencias
- Un contenedor más que operar, pero aislado y reemplazable (p. ej. por uno con OCR) sin tocar la app.
- Los PDFs escaneados sin capa de texto devuelven 0 chunks y la app responde un error claro: el OCR queda fuera del alcance de v1.
