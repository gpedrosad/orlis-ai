/**
 * Servidor MCP (stdio) opcional que expone la herramienta `search_documents`.
 * Busca en los documentos de MCP_OWNER_EMAIL (fijado por entorno, no por el
 * cliente, para que el modelo no pueda leer documentos de otra persona).
 *
 *   MCP_OWNER_EMAIL=ana@example.com DATABASE_URL=... OPENROUTER_API_KEY=... npm run mcp
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { closePool } from "@/lib/db";
import { createEmbeddingProvider } from "@/lib/embeddings";
import { retrieve } from "@/lib/rag/answer";
import { appStore } from "@/lib/services";

export function createOrlisMcpServer(ownerEmail: string) {
  const server = new McpServer({ name: "orlis", version: "0.1.0" });

  server.registerTool(
    "search_documents",
    {
      title: "Buscar en documentos",
      description:
        "Búsqueda semántica en los documentos cargados en Orlis. Devuelve los fragmentos más relevantes con título, página y similitud.",
      inputSchema: {
        query: z.string().min(2).describe("Texto a buscar"),
        k: z.number().int().min(1).max(10).optional().describe("Cantidad de fragmentos (default 5)"),
      },
    },
    async ({ query, k }) => {
      const { chunks } = await retrieve(
        { store: appStore(), embedder: createEmbeddingProvider() },
        { ownerEmail, question: query, k: k ?? 5 },
      );
      const results = chunks.map((c, i) => ({
        n: i + 1,
        document: c.documentTitle,
        page: c.page,
        chunk: c.chunkIndex,
        score: Number(c.score.toFixed(4)),
        text: c.content,
      }));
      return { content: [{ type: "text" as const, text: JSON.stringify(results, null, 2) }] };
    },
  );

  return server;
}

async function main() {
  const owner = process.env.MCP_OWNER_EMAIL?.trim().toLowerCase();
  if (!owner) throw new Error("Falta MCP_OWNER_EMAIL");
  const server = createOrlisMcpServer(owner);
  await server.connect(new StdioServerTransport());
  // stdout es el canal del protocolo: los logs van a stderr.
  console.error(`Orlis MCP listo (documentos de ${owner})`);
  process.on("SIGINT", () => {
    void closePool().finally(() => process.exit(0));
  });
}

if (process.argv[1]?.endsWith("server.ts")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
