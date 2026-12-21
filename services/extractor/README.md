# Orlis extractor (FastAPI)

Microservicio mínimo: recibe un PDF (o texto) y devuelve el texto troceado en chunks con número de página.

- `GET /health`
- `POST /extract` (multipart): `file`, opcionales `chunk_size` (200–4000, default 800) y `chunk_overlap` (default 120).
  Si existe `EXTRACTOR_API_KEY`, exige el header `x-api-key`.

```bash
pip install -r requirements-dev.txt
ruff check . && pytest
uvicorn app.main:app --port 8000
```
