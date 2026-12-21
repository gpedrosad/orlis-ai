from app.chunking import chunk_pages, chunk_text, split_sentences


def test_split_sentences_respects_lines_and_periods():
    text = "# Título\nPrimera oración. Segunda oración.\n\nTercera."
    assert split_sentences(text) == ["# Título", "Primera oración.", "Segunda oración.", "Tercera."]


def test_short_text_is_single_chunk():
    chunks = chunk_text("Hola mundo. Esto es Orlis.")
    assert len(chunks) == 1
    assert chunks[0].index == 0
    assert chunks[0].page is None


def test_chunks_respect_max_chars_and_overlap():
    sentences = [f"Oración número {i} con algo de texto de relleno." for i in range(40)]
    chunks = chunk_text(" ".join(sentences), max_chars=200, overlap_chars=60)
    assert len(chunks) > 1
    assert all(len(c.text) <= 200 for c in chunks)
    # Solapamiento: la última oración de un chunk reaparece al inicio del siguiente.
    first_last = chunks[0].text.split("\n")[-1]
    assert chunks[1].text.startswith(first_last)
    assert [c.index for c in chunks] == list(range(len(chunks)))


def test_long_sentence_is_hard_split():
    chunks = chunk_text("x" * 1000, max_chars=300, overlap_chars=0)
    assert [len(c.text) for c in chunks] == [300, 300, 300, 100]


def test_chunk_pages_keeps_page_numbers_and_global_index():
    chunks = chunk_pages(["Página uno.", "", "Página tres."])
    assert [(c.index, c.page) for c in chunks] == [(0, 1), (1, 3)]
