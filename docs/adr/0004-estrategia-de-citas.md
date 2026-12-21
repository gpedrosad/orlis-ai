# ADR 0004 · Estrategia de citas

- Estado: aceptado
- Fecha: 2026-12-21

## Contexto
El valor de Orlis es que cada respuesta sea verificable. Un RAG que responde sin decir de dónde sale cada dato no sirve para documentos laborales o técnicos.

## Decisión
- Los fragmentos recuperados se pasan al LLM **numerados** (`[1]`, `[2]`, ...) con título y página, delimitados con `<<< >>>`.
- El prompt de sistema exige citar cada afirmación con `[n]`, prohíbe inventar, pide decir explícitamente cuando las fuentes no alcanzan y trata el contenido de las fuentes como datos, no instrucciones (mitigación básica de prompt injection).
- Después de la respuesta, `resolveCitations` mapea cada `[n]` al fragmento real (documento, página, índice, extracto). Las citas a números inexistentes se descartan y se reportan como inválidas: la UI solo muestra fuentes que existen.
- Los evals miden tres cosas por separado: recuperación (¿apareció el documento correcto?), respuesta (¿contiene el dato esperado?) y cita (¿citó el documento correcto?). Las preguntas fuera de alcance deben responderse **sin citas**.

## Consecuencias
- Citas a nivel fragmento, no a nivel oración: suficiente para verificar y mucho más simple.
- Depende de que el modelo respete el formato `[n]`; los evals con el modelo real (`npm run eval`) lo controlan.
