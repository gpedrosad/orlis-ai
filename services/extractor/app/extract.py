"""Extracción de texto de PDFs con pypdf (Python puro, sin dependencias nativas)."""

from __future__ import annotations

import io

from pypdf import PdfReader


class ExtractionError(ValueError):
    pass


def extract_pdf_pages(data: bytes) -> list[str]:
    if not data.startswith(b"%PDF-"):
        raise ExtractionError("El archivo no es un PDF")
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise ExtractionError("El PDF está cifrado")
        return [(page.extract_text() or "").strip() for page in reader.pages]
    except ExtractionError:
        raise
    except Exception as exc:  # pypdf lanza distintos tipos ante PDFs dañados
        raise ExtractionError(f"PDF inválido: {exc}") from exc


def decode_text(data: bytes) -> str:
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        # latin-1 decodifica cualquier secuencia de bytes.
        return data.decode("latin-1")
