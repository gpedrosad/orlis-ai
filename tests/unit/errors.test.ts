import { describe, expect, it } from "vitest";
import {
  classifyApiError,
  ExtractorUnavailableError,
  formatDbPageError,
  IngestError,
  ProviderError,
} from "@/lib/errors";

describe("clasificación de errores de API", () => {
  it("mapea errores de entrada y de servicios externos a códigos HTTP y mensajes claros en español", () => {
    expect(classifyApiError(new IngestError("El PDF está cifrado"))).toMatchObject({
      status: 400,
      code: "bad_request",
      message: "El PDF está cifrado",
    });

    expect(classifyApiError(new ExtractorUnavailableError("down", 503))).toMatchObject({
      status: 503,
      code: "extractor_unavailable",
    });

    expect(classifyApiError(new ProviderError("rate limit", { provider: "openrouter", status: 429 }))).toMatchObject({
      status: 429,
      code: "provider_rate_limit",
    });

    expect(classifyApiError(new ProviderError("sin saldo", { provider: "openrouter", status: 402 }))).toMatchObject({
      status: 502,
      code: "provider_credits",
    });

    expect(classifyApiError(new ProviderError("bad key", { provider: "openrouter", status: 401 }))).toMatchObject({
      status: 502,
      code: "provider_auth",
    });

    const timeoutErr = new Error("The operation was aborted due to timeout");
    timeoutErr.name = "TimeoutError";
    expect(classifyApiError(timeoutErr)).toMatchObject({ status: 504, code: "timeout" });

    expect(classifyApiError(new Error("Falta OPENROUTER_API_KEY"))).toMatchObject({
      status: 503,
      code: "config_missing",
    });

    const dbErr = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), { code: "ECONNREFUSED" });
    const dbClassified = classifyApiError(dbErr);
    expect(dbClassified).toMatchObject({ status: 503, code: "db_unavailable" });
    expect(dbClassified.message).not.toContain("127.0.0.1");

    const dbTimeout = Object.assign(new Error("connect ETIMEDOUT 10.0.0.1:5432"), { code: "ETIMEDOUT" });
    expect(classifyApiError(dbTimeout)).toMatchObject({ status: 503, code: "db_unavailable" });
  });

  it("no filtra mensajes internos desconocidos en errores 500", () => {
    const res = classifyApiError(new Error("detalle interno sensible"), "Error genérico.");
    expect(res).toEqual({ status: 500, code: "internal_error", message: "Error genérico." });
  });

  it("formatea errores de base de datos para páginas en español sin exponer detalles crudos", () => {
    const connErr = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), { code: "ECONNREFUSED" });
    const msg = formatDbPageError(connErr, "tus documentos");
    expect(msg).toContain("No se pudo conectar con la base de datos");
    expect(msg).not.toContain("ECONNREFUSED");
  });
});
