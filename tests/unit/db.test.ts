import type { Pool } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { closePool, getPool } from "@/lib/db";
import { PgVectorStore } from "@/lib/store/pgvector";

afterEach(async () => {
  await closePool();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("cortes de conexión con Postgres", () => {
  it("perder una conexión ociosa se registra y no tira abajo el proceso", () => {
    vi.stubEnv("DATABASE_URL", "postgres://u:p@127.0.0.1:1/x");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Un EventEmitter sin listener de "error" lanza la excepción al emitir.
    expect(() => getPool().emit("error", new Error("Connection terminated unexpectedly"), {} as never)).not.toThrow();
    expect(log).toHaveBeenCalledOnce();
  });

  it("si el corte ocurre guardando un documento, propaga el error original y descarta la conexión", async () => {
    const release = vi.fn();
    const query = vi.fn(async (sql: string) => {
      if (sql === "BEGIN") return { rows: [] };
      if (sql === "ROLLBACK") throw new Error("Client has encountered a connection error and is not queryable");
      throw new Error("Connection terminated unexpectedly");
    });
    const store = new PgVectorStore({ connect: async () => ({ query, release }) } as unknown as Pool);
    const doc = { ownerEmail: "a@x", title: "t", source: "upload" as const, mimeType: null, charCount: 0, chunks: [] };
    await expect(store.addDocument(doc)).rejects.toThrow("Connection terminated unexpectedly");
    expect(release).toHaveBeenCalledWith(true);
  });
});
