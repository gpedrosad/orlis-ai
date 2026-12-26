/**
 * Errores tipados y clasificación segura para respuestas HTTP y UI en español.
 * Los mensajes internos crudos se registran en logs del servidor; al cliente solo
 * se devuelven mensajes claros en español sin exponer detalles sensibles.
 */

/** Error de entrada del usuario en la ingesta (se responde 400, no 500). */
export class IngestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IngestError";
  }
}

/** El microservicio Python de extracción no respondió o devolvió un error de servidor. */
export class ExtractorUnavailableError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ExtractorUnavailableError";
    this.status = status;
  }
}

/** Error del proveedor externo de LLM o embeddings (OpenRouter). */
export class ProviderError extends Error {
  readonly provider: string;
  readonly status?: number;

  constructor(message: string, opts: { provider: string; status?: number }) {
    super(message);
    this.name = "ProviderError";
    this.provider = opts.provider;
    this.status = opts.status;
  }
}

export interface ClassifiedApiError {
  status: number;
  message: string;
  code:
    | "bad_request"
    | "provider_rate_limit"
    | "provider_credits"
    | "provider_auth"
    | "provider_error"
    | "timeout"
    | "extractor_unavailable"
    | "db_unavailable"
    | "config_missing"
    | "internal_error";
}

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === "TimeoutError" || err.name === "AbortError" || /timed?\s*out/i.test(err.message);
}

function isDatabaseConnectionError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as { code?: string }).code;
  if (
    code &&
    ["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "ECONNRESET", "57P01", "57P03", "28P01", "3D000", "08001", "08006"].includes(
      code,
    )
  ) {
    return true;
  }
  return /ECONNREFUSED|ENOTFOUND|Connection terminated|connect ETIMEDOUT/i.test(err.message);
}

export function classifyApiError(
  err: unknown,
  fallbackMessage = "Ocurrió un error interno. Intentá de nuevo en unos momentos.",
): ClassifiedApiError {
  if (err instanceof IngestError) {
    return { status: 400, message: err.message, code: "bad_request" };
  }

  if (err instanceof ExtractorUnavailableError) {
    return {
      status: 503,
      message: "El servicio extractor de PDFs no está disponible en este momento. Intentá de nuevo más tarde.",
      code: "extractor_unavailable",
    };
  }

  if (err instanceof ProviderError) {
    if (err.status === 429) {
      return {
        status: 429,
        message: "El proveedor de IA alcanzó el límite temporal de solicitudes. Esperá unos segundos e intentá de nuevo.",
        code: "provider_rate_limit",
      };
    }
    if (err.status === 402) {
      return {
        status: 502,
        message: "El proveedor de IA (OpenRouter) informó saldo insuficiente para procesar la solicitud.",
        code: "provider_credits",
      };
    }
    if (err.status === 401 || err.status === 403) {
      return {
        status: 502,
        message: "Error de autenticación con el proveedor de IA (OpenRouter). Revisá la configuración del servidor.",
        code: "provider_auth",
      };
    }
    if (err.status && err.status >= 500) {
      return {
        status: 502,
        message: "El proveedor de IA (OpenRouter) tuvo un fallo temporal. Intentá de nuevo en unos instantes.",
        code: "provider_error",
      };
    }
    return {
      status: 502,
      message: "El proveedor de IA devolvió una respuesta inválida. Intentá de nuevo.",
      code: "provider_error",
    };
  }

  // Antes que el timeout genérico: "connect ETIMEDOUT" es la base que no responde.
  if (isDatabaseConnectionError(err)) {
    return {
      status: 503,
      message: "No se pudo conectar con la base de datos. Verificá que Postgres esté activo e intentá de nuevo.",
      code: "db_unavailable",
    };
  }

  if (isTimeoutError(err)) {
    return {
      status: 504,
      message: "La solicitud superó el tiempo máximo de espera. Intentá de nuevo.",
      code: "timeout",
    };
  }

  if (err instanceof Error) {
    if (err.message.includes("OPENROUTER_API_KEY")) {
      return {
        status: 503,
        message: "El proveedor de IA no está configurado en el servidor (falta OPENROUTER_API_KEY).",
        code: "config_missing",
      };
    }
    if (err.message.includes("DATABASE_URL")) {
      return {
        status: 503,
        message: "La base de datos no está configurada en el servidor (falta DATABASE_URL).",
        code: "db_unavailable",
      };
    }
  }

  return { status: 500, message: fallbackMessage, code: "internal_error" };
}

/** Mensaje claro en español para páginas server-side cuando falla Postgres. */
export function formatDbPageError(err: unknown, context: string): string {
  if (err instanceof Error && err.message.includes("DATABASE_URL")) {
    return "Falta configurar DATABASE_URL en el servidor.";
  }
  if (isDatabaseConnectionError(err)) {
    return `No se pudo conectar con la base de datos para cargar ${context}. Verificá que Postgres esté activo e intentá recargar la página.`;
  }
  return `No se pudieron cargar ${context} por un error en la base de datos. Intentá recargar la página.`;
}
