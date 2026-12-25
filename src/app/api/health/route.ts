import { checkDatabase } from "@/lib/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 200 si la base responde; 503 si no, con un motivo genérico (sin detalles de conexión). */
export async function GET() {
  const db = await checkDatabase();
  const ok = db === "ok";
  return Response.json(
    { status: ok ? "ok" : "error", service: "orlis", db },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
