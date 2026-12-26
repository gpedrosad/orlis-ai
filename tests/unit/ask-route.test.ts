import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/ask/route";

vi.mock("@/auth", () => ({ currentUserEmail: async () => "ana@example.com" }));

async function ask(body: string) {
  const res = await POST(new Request("http://localhost/api/ask", { method: "POST", body }));
  return { status: res.status, error: ((await res.json()) as { error: string }).error };
}

describe("validación de POST /api/ask", () => {
  it("distingue documentIds inválidos de una pregunta inválida", async () => {
    const badIds = await ask(JSON.stringify({ question: "¿Cuánto cuesta?", documentIds: ["no-es-uuid"] }));
    expect(badIds.status).toBe(400);
    expect(badIds.error).toMatch(/selección de documentos/);

    for (const body of [JSON.stringify({ question: "a" }), JSON.stringify({ question: "", documentIds: ["x"] }), "no json"]) {
      const res = await ask(body);
      expect(res.status).toBe(400);
      expect(res.error).toMatch(/entre 3 y 2000 caracteres/);
    }
  });
});
