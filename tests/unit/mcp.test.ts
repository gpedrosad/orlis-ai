import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createOrlisMcpServer } from "../../mcp/server";

describe("servidor MCP", () => {
  it("expone la herramienta search_documents con su esquema", async () => {
    const server = createOrlisMcpServer("ana@example.com");
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "orlis-test", version: "0.0.0" });
    await client.connect(clientTransport);

    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === "search_documents");
    expect(tool).toBeDefined();
    expect(tool?.inputSchema.required).toEqual(["query"]);
    expect(Object.keys(tool?.inputSchema.properties ?? {})).toEqual(["query", "k"]);

    await client.close();
    await server.close();
  });
});
