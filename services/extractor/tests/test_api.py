from fastapi.testclient import TestClient

from app.main import app

from .pdf_factory import make_pdf

client = TestClient(app)


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


def test_extract_pdf_returns_chunks_with_pages():
    pdf = make_pdf(["La garantia del sensor es de 24 meses.", "El alcance es de 2 kilometros."])
    res = client.post("/extract", files={"file": ("ficha.pdf", pdf, "application/pdf")})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["kind"] == "pdf"
    assert body["pages"] == 2
    assert [c["page"] for c in body["chunks"]] == [1, 2]
    assert "24 meses" in body["chunks"][0]["text"]
    assert "2 kilometros" in body["chunks"][1]["text"]


def test_extract_text_file():
    res = client.post(
        "/extract",
        files={"file": ("notas.md", b"# Notas\n\nOrlis cita sus fuentes.", "text/markdown")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["kind"] == "text"
    assert body["chunks"][0]["text"] == "# Notas\nOrlis cita sus fuentes."


def test_declared_text_type_wins_over_pdf_extension():
    # El webhook envía texto ya extraído conservando el nombre original del archivo.
    res = client.post(
        "/extract",
        files={"file": ("contrato.pdf", b"El plazo es de 30 dias.", "text/markdown")},
    )
    assert res.status_code == 200, res.text
    assert res.json()["kind"] == "text"


def test_decodes_windows_text_files():
    text = "Año “2026”: garantía."
    for encoding in ("cp1252", "utf-16", "utf-8-sig"):
        files = {"file": ("nota.txt", text.encode(encoding), "text/plain")}
        res = client.post("/extract", files=files)
        assert res.json()["chunks"][0]["text"] == text, encoding


def test_rejects_unsupported_type():
    res = client.post("/extract", files={"file": ("foto.png", b"\x89PNG", "image/png")})
    assert res.status_code == 415


def test_rejects_invalid_pdf():
    res = client.post("/extract", files={"file": ("roto.pdf", b"no es un pdf", "application/pdf")})
    assert res.status_code == 422


def test_api_key_is_enforced_when_configured(monkeypatch):
    monkeypatch.setenv("EXTRACTOR_API_KEY", "clave-de-prueba")
    files = {"file": ("a.txt", b"Hola.", "text/plain")}
    assert client.post("/extract", files=files).status_code == 401
    ok = client.post("/extract", files=files, headers={"x-api-key": "clave-de-prueba"})
    assert ok.status_code == 200
