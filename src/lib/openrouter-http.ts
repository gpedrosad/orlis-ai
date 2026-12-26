import { ProviderError } from "@/lib/errors";

interface Request {
  url: string;
  apiKey: string;
  body: unknown;
  timeoutMs: number;
  fetchImpl: typeof fetch;
  /** Encabezado de los mensajes de error, p. ej. "Error de OpenRouter". */
  errorLabel: string;
}

interface ErrorBody {
  error?: { message?: string; code?: number | string } | null;
}

const isAbort = (err: unknown) => err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");

/**
 * POST JSON a OpenRouter. Toda falla sale como `ProviderError`, salvo el timeout, que se propaga
 * tal cual (también si vence mientras se lee el cuerpo). OpenRouter puede responder 200 con
 * `{ error: { code, message } }` si el proveedor falla después de enviar los headers.
 */
export async function postOpenRouter<T extends object>(req: Request): Promise<T> {
  const fail = (status: number, detail: string) =>
    new ProviderError(`${req.errorLabel} (${status}): ${detail}`, { provider: "openrouter", status });

  let res: Response;
  try {
    res = await req.fetchImpl(req.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${req.apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "Orlis",
      },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(req.timeoutMs),
    });
  } catch (err) {
    if (isAbort(err)) throw err;
    throw fail(503, `no se pudo conectar (${err instanceof Error ? err.message : String(err)})`);
  }

  const json = ((await res.json().catch((err: unknown) => {
    if (isAbort(err)) throw err;
    return null;
  })) ?? {}) as T & ErrorBody;
  if (!res.ok) throw fail(res.status, json.error?.message ?? "respuesta inválida");
  if (json.error) {
    const code = Number(json.error.code);
    throw fail(code >= 400 && code <= 599 ? code : 502, json.error.message ?? "respuesta inválida");
  }
  return json;
}
