"""Troceo de texto que respeta párrafos, líneas y oraciones.

Mismo algoritmo que ``src/lib/rag/chunker.ts`` (TypeScript): acumula oraciones
hasta ``max_chars`` y arrastra las últimas como solapamiento.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

_SENTENCE_BOUNDARY = re.compile(r"(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡0-9\"(])")
_PARAGRAPH_BOUNDARY = re.compile(r"\n\s*\n")


@dataclass(frozen=True)
class Chunk:
    index: int
    text: str
    page: int | None


def split_sentences(text: str) -> list[str]:
    out: list[str] = []
    for line in re.split(r"\n+", text):
        line = re.sub(r"\s+", " ", line).strip()
        if not line:
            continue
        out.extend(s.strip() for s in _SENTENCE_BOUNDARY.split(line) if s.strip())
    return out


def chunk_text(
    text: str,
    max_chars: int = 800,
    overlap_chars: int = 120,
    page: int | None = None,
    start_index: int = 0,
) -> list[Chunk]:
    if max_chars < 50:
        raise ValueError("max_chars debe ser >= 50")
    overlap_chars = max(0, min(overlap_chars, max_chars // 2))

    units: list[str] = []
    for para in _PARAGRAPH_BOUNDARY.split(text):
        for sentence in split_sentences(para):
            if len(sentence) <= max_chars:
                units.append(sentence)
            else:
                units.extend(sentence[i : i + max_chars] for i in range(0, len(sentence), max_chars))

    chunks: list[Chunk] = []
    current: list[str] = []
    length = 0

    def flush() -> None:
        if current:
            chunks.append(Chunk(start_index + len(chunks), "\n".join(current), page))

    for unit in units:
        if length > 0 and length + 1 + len(unit) > max_chars:
            flush()
            carry: list[str] = []
            carry_len = 0
            for prev in reversed(current):
                if carry_len + len(prev) > overlap_chars:
                    break
                carry.insert(0, prev)
                carry_len += len(prev) + 1
            current = carry
            length = carry_len
        current.append(unit)
        length += (1 if length > 0 else 0) + len(unit)
    flush()
    return chunks


def chunk_pages(pages: list[str], max_chars: int = 800, overlap_chars: int = 120) -> list[Chunk]:
    """Trocea página por página para poder citar el número de página."""
    chunks: list[Chunk] = []
    for number, page_text in enumerate(pages, start=1):
        chunks.extend(
            chunk_text(page_text, max_chars, overlap_chars, page=number, start_index=len(chunks))
        )
    return chunks
