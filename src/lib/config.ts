/**
 * Configuración leída desde variables de entorno, siempre de forma perezosa
 * (en cada llamada) para que tests y scripts puedan cambiar `process.env`.
 */

export const DEFAULT_LLM_MODEL = "deepseek/deepseek-v4.1-flash";
export const DEFAULT_EMBEDDING_MODEL = "openai/text-embedding-3-small";
/** Debe coincidir con la columna `vector(1536)` de db/migrations/001_init.sql. */
export const DEFAULT_EMBEDDING_DIMENSIONS = 1536;
export const DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

function env(name: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v.trim() === "" ? undefined : v.trim();
}

function numberEnv(name: string, fallback: number): number {
  const raw = env(name);
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`La variable ${name} debe ser numérica`);
  return n;
}

function optionalNumberEnv(name: string): number | null {
  const raw = env(name);
  if (raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** Proveedores de modelos de Google quedan fuera por decisión del proyecto (ver ADR 0001). */
export function assertAllowedModel(model: string): void {
  const lower = model.toLowerCase();
  if (lower.startsWith("google/") || lower.includes("gemini")) {
    throw new Error(`Modelo no permitido en Orlis: ${model} (no se usan modelos de Google)`);
  }
}

export function llmConfig() {
  const provider = (env("LLM_PROVIDER") ?? "openrouter") as "openrouter" | "mock";
  const model = env("OPENROUTER_MODEL") ?? DEFAULT_LLM_MODEL;
  assertAllowedModel(model);
  return {
    provider,
    model,
    apiKey: env("OPENROUTER_API_KEY"),
    baseUrl: env("OPENROUTER_BASE_URL") ?? DEFAULT_OPENROUTER_BASE_URL,
    priceInputPerMTok: optionalNumberEnv("LLM_PRICE_INPUT_PER_MTOK"),
    priceOutputPerMTok: optionalNumberEnv("LLM_PRICE_OUTPUT_PER_MTOK"),
  };
}

export function embeddingConfig() {
  const provider = (env("EMBEDDING_PROVIDER") ?? "openrouter") as "openrouter" | "hash";
  const model = env("EMBEDDING_MODEL") ?? DEFAULT_EMBEDDING_MODEL;
  assertAllowedModel(model);
  return {
    provider,
    model,
    dimensions: numberEnv("EMBEDDING_DIMENSIONS", DEFAULT_EMBEDDING_DIMENSIONS),
    /** Solo se envía `dimensions` a la API si se configuró explícitamente. */
    dimensionsExplicit: env("EMBEDDING_DIMENSIONS") !== undefined,
    apiKey: env("OPENROUTER_API_KEY"),
    baseUrl: env("OPENROUTER_BASE_URL") ?? DEFAULT_OPENROUTER_BASE_URL,
  };
}

export function ragConfig() {
  return { topK: numberEnv("RAG_TOP_K", 4) };
}

export function extractorConfig() {
  return { url: env("EXTRACTOR_URL"), apiKey: env("EXTRACTOR_API_KEY") };
}

export function webhookConfig() {
  return {
    secret: env("WEBHOOK_SECRET"),
    toleranceSeconds: numberEnv("WEBHOOK_TOLERANCE_SECONDS", 300),
  };
}
