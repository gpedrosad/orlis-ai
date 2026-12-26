"""Orlis extractor: microservicio mínimo que extrae texto de PDFs y lo trocea."""

from __future__ import annotations

import os
import secrets

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile

from .chunking import chunk_pages, chunk_text
from .extract import ExtractionError, decode_text, extract_pdf_pages

MAX_BYTES = 15 * 1024 * 1024
TEXT_TYPES = {"text/plain", "text/markdown", "text/x-markdown"}

app = FastAPI(title="Orlis extractor", version="0.1.0")


def _check_api_key(x_api_key: str | None) -> None:
    expected = os.environ.get("EXTRACTOR_API_KEY")
    if expected and not (x_api_key and secrets.compare_digest(x_api_key, expected)):
        raise HTTPException(status_code=401, detail="API key inválida")


def _kind(content_type: str | None, filename: str | None) -> str:
    ctype = (content_type or "").split(";")[0].strip().lower()
    name = (filename or "").lower()
    # El tipo declarado manda; la extensión solo se usa si no alcanza para decidir.
    if ctype == "application/pdf":
        return "pdf"
    if ctype in TEXT_TYPES:
        return "text"
    if name.endswith(".pdf"):
        return "pdf"
    if name.endswith((".txt", ".md", ".markdown")):
        return "text"
    raise HTTPException(status_code=415, detail=f"Tipo no soportado: {ctype or 'desconocido'}")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/extract")
async def extract(
    file: UploadFile = File(...),
    chunk_size: int = Form(800, ge=200, le=4000),
    chunk_overlap: int = Form(120, ge=0, le=1000),
    x_api_key: str | None = Header(default=None),
) -> dict:
    _check_api_key(x_api_key)
    kind = _kind(file.content_type, file.filename)
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="El archivo supera los 15 MB")
    if not data:
        raise HTTPException(status_code=400, detail="El archivo está vacío")

    try:
        if kind == "pdf":
            pages = extract_pdf_pages(data)
            chunks = chunk_pages(pages, chunk_size, chunk_overlap)
            char_count = sum(len(p) for p in pages)
            page_count = len(pages)
        else:
            text = decode_text(data)
            chunks = chunk_text(text, chunk_size, chunk_overlap)
            char_count = len(text)
            page_count = 1
    except ExtractionError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return {
        "filename": file.filename,
        "kind": kind,
        "pages": page_count,
        "char_count": char_count,
        "chunks": [{"index": c.index, "text": c.text, "page": c.page} for c in chunks],
    }
