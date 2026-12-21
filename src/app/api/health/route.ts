export const dynamic = "force-dynamic";

/** Liveness simple, sin tocar la base (lo usa Playwright para esperar al server). */
export function GET() {
  return Response.json({ status: "ok", service: "orlis" });
}
