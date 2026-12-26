import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertAllowedModel, DEFAULT_LLM_MODEL, llmConfig } from "@/lib/config";
import { HashEmbeddingProvider, OpenRouterEmbeddingProvider } from "@/lib/embeddings";
import { classifyApiError, ProviderError } from "@/lib/errors";
import { OpenRouterChatProvider } from "@/lib/llm";
import { DEFAULT_MAX_TOKENS } from "@/lib/llm/openrouter";
import { cosine } from "@/lib/store/memory";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("configuración del LLM", () => {
  it("usa por defecto el modelo barato de DeepSeek y respeta OPENROUTER_MODEL", () => {
    vi.stubEnv("OPENROUTER_MODEL", "");
    expect(llmConfig().model).toBe(DEFAULT_LLM_MODEL);
    expect(DEFAULT_LLM_MODEL).toBe("deepseek/deepseek-v4.1-flash");
    vi.stubEnv("OPENROUTER_MODEL", "deepseek/otro-modelo");
    expect(llmConfig().model).toBe("deepseek/otro-modelo");
  });

  it("rechaza modelos de Google", () => {
    expect(() => assertAllowedModel("google/gemini-2.5-flash")).toThrow();
    expect(() => assertAllowedModel("some/gemini-proxy")).toThrow();
    expect(() => assertAllowedModel("deepseek/deepseek-v4.1-flash")).not.toThrow();
  });
});

describe("OpenRouterChatProvider", () => {
  it("envía el modelo y pide el costo; lee tokens y costo informados", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        model: "deepseek/deepseek-v4.1-flash",
        choices: [{ message: { content: "Respuesta [1]" } }],
        usage: { prompt_tokens: 120, completion_tokens: 30, cost: 0.000042 },
      }),
    );
    const llm = new OpenRouterChatProvider({ apiKey: "k", model: "deepseek/deepseek-v4.1-flash", fetchImpl });
    const r = await llm.chat([{ role: "user", content: "hola" }]);
    expect(r).toMatchObject({ text: "Respuesta [1]", inputTokens: 120, outputTokens: 30, costUsd: 0.000042, costSource: "provider" });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe("https://openrouter.ai/api/v1/chat/completions");
    const sent = JSON.parse(String(init?.body));
    expect(sent.model).toBe("deepseek/deepseek-v4.1-flash");
    expect(sent.usage).toEqual({ include: true });
  });

  it("deja margen para los tokens de razonamiento y respeta un maxTokens explícito", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse({ choices: [{ message: { content: "ok" } }] }));
    const llm = new OpenRouterChatProvider({ apiKey: "k", model: "m/x", fetchImpl });
    await llm.chat([]);
    await llm.chat([], { maxTokens: 50 });
    const sent = fetchImpl.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).max_tokens);
    expect(sent).toEqual([DEFAULT_MAX_TOKENS, 50]);
    expect(DEFAULT_MAX_TOKENS).toBeGreaterThanOrEqual(2000);
  });

  it("marca como cortada la respuesta que termina por límite de tokens", async () => {
    const withFinish = (finish_reason: string, content: string) =>
      new OpenRouterChatProvider({
        apiKey: "k",
        model: "m/x",
        fetchImpl: async () => jsonResponse({ choices: [{ message: { content }, finish_reason }] }),
      });
    expect(await withFinish("length", "La única información disponible indica").chat([])).toMatchObject({ truncated: true });
    expect(await withFinish("stop", "Completa [1].").chat([])).toMatchObject({ truncated: false });
    await expect(withFinish("length", "").chat([])).rejects.toThrow(/límite de tokens/);
  });

  it("si no viene el costo usa precios configurados, y si no hay, null", async () => {
    const body = { choices: [{ message: { content: "ok" } }], usage: { prompt_tokens: 1_000_000, completion_tokens: 0 } };
    const withPrices = new OpenRouterChatProvider({
      apiKey: "k",
      model: "m/x",
      priceInputPerMTok: 0.2,
      priceOutputPerMTok: 0.8,
      fetchImpl: async () => jsonResponse(body),
    });
    expect(await withPrices.chat([])).toMatchObject({ costUsd: 0.2, costSource: "env-pricing" });
    const withoutPrices = new OpenRouterChatProvider({ apiKey: "k", model: "m/x", fetchImpl: async () => jsonResponse(body) });
    expect(await withoutPrices.chat([])).toMatchObject({ costUsd: null, costSource: null });
  });

  it("propaga errores de la API y rechaza respuestas vacías", async () => {
    const llm = new OpenRouterChatProvider({
      apiKey: "k",
      model: "m/x",
      fetchImpl: async () => jsonResponse({ error: { message: "sin saldo" } }, 402),
    });
    await expect(llm.chat([])).rejects.toThrow(/402.*sin saldo/);

    const emptyLlm = new OpenRouterChatProvider({
      apiKey: "k",
      model: "m/x",
      fetchImpl: async () => jsonResponse({ choices: [{ message: { content: "   " } }] }),
    });
    await expect(emptyLlm.chat([])).rejects.toBeInstanceOf(ProviderError);
  });
});

describe("embeddings", () => {
  it("OpenRouter: ordena por índice, valida dimensiones y suma costo", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        data: [
          { index: 1, embedding: [0, 1, 0] },
          { index: 0, embedding: [1, 0, 0] },
        ],
        usage: { prompt_tokens: 8, cost: 0.0000001 },
      }),
    );
    const p = new OpenRouterEmbeddingProvider({ apiKey: "k", model: "openai/text-embedding-3-small", dimensions: 3, fetchImpl });
    const r = await p.embed(["a", "b"]);
    expect(r.vectors).toEqual([
      [1, 0, 0],
      [0, 1, 0],
    ]);
    expect(r.costUsd).toBeCloseTo(0.0000001);
    const bad = new OpenRouterEmbeddingProvider({ apiKey: "k", model: "x/y", dimensions: 4, fetchImpl });
    await expect(bad.embed(["a", "b"])).rejects.toThrow(/dimensiones/);

    const mismatch = new OpenRouterEmbeddingProvider({
      apiKey: "k",
      model: "x/y",
      dimensions: 3,
      fetchImpl: async () => jsonResponse({ data: [{ index: 0, embedding: [1, 0, 0] }] }),
    });
    await expect(mismatch.embed(["a", "b"])).rejects.toBeInstanceOf(ProviderError);
  });

  it("hash local: determinístico y textos parecidos quedan más cerca", async () => {
    const p = new HashEmbeddingProvider(256);
    const { vectors } = await p.embed([
      "La garantía del sensor es de 24 meses",
      "¿Qué garantía tiene el sensor?",
      "Las vacaciones se solicitan en el portal",
    ]);
    expect(vectors[0]).toHaveLength(256);
    expect((await p.embed(["La garantía del sensor es de 24 meses"])).vectors[0]).toEqual(vectors[0]);
    expect(cosine(vectors[0], vectors[1])).toBeGreaterThan(cosine(vectors[2], vectors[1]));
  });
});

describe("fallas de OpenRouter (chat y embeddings)", () => {
  const call = {
    chat: (fetchImpl: typeof fetch, extra = {}) =>
      new OpenRouterChatProvider({ apiKey: "k", model: "m/x", fetchImpl, ...extra }).chat([]),
    embeddings: (fetchImpl: typeof fetch, extra = {}) =>
      new OpenRouterEmbeddingProvider({ apiKey: "k", model: "m/x", dimensions: 3, fetchImpl, ...extra }).embed(["a"]),
  };

  for (const [name, run] of Object.entries(call)) {
    const codeOf = async (fetchImpl: typeof fetch, extra = {}) => {
      const err = await run(fetchImpl, extra).then(
        () => null,
        (e: unknown) => e,
      );
      return classifyApiError(err).code;
    };

    it(`${name}: un 200 con error en el cuerpo se clasifica por su código`, async () => {
      expect(await codeOf(async () => jsonResponse({ error: { code: 429, message: "x" } }))).toBe("provider_rate_limit");
      expect(await codeOf(async () => jsonResponse({ error: { code: 402, message: "x" } }))).toBe("provider_credits");
      expect(await codeOf(async () => jsonResponse({ error: { code: "raro", message: "x" } }))).toBe("provider_error");
      expect(await codeOf(async () => jsonResponse(null))).toBe("provider_error");
    });

    it(`${name}: si no se puede conectar es una falla del proveedor, no un error interno`, async () => {
      const unreachable = async () => {
        throw new TypeError("fetch failed");
      };
      expect(await codeOf(unreachable)).toBe("provider_error");
    });

    it(`${name}: si el plazo vence leyendo el cuerpo se informa como timeout`, async () => {
      const server = createServer((_req, res) => {
        res.writeHead(200, { "content-type": "application/json" });
        res.write(" "); // OpenRouter manda headers y espacios mientras el modelo trabaja.
      });
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      try {
        const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        expect(await codeOf(fetch, { baseUrl, timeoutMs: 200 })).toBe("timeout");
      } finally {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
      }
    });
  }
});
