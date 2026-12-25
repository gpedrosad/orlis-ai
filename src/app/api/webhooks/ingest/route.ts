import { webhookConfig } from "@/lib/config";
import { getPool } from "@/lib/db";
import { classifyApiError, IngestError } from "@/lib/errors";
import { ingestWithEnv } from "@/lib/services";
import { handleIngestWebhook } from "@/lib/webhook/handler";

export const runtime = "nodejs";

/** Webhook firmado (HMAC-SHA256) para ingerir documentos desde otros sistemas. */
export async function POST(req: Request) {
  const cfg = webhookConfig();
  try {
    return await handleIngestWebhook(req, {
      secret: cfg.secret,
      toleranceSeconds: cfg.toleranceSeconds,
      registerDelivery: async (deliveryId) => {
        const res = await getPool().query(
          "INSERT INTO webhook_deliveries (delivery_id) VALUES ($1) ON CONFLICT DO NOTHING",
          [deliveryId],
        );
        return (res.rowCount ?? 0) === 1;
      },
      releaseDelivery: async (deliveryId) => {
        await getPool().query("DELETE FROM webhook_deliveries WHERE delivery_id = $1", [deliveryId]);
      },
      ingest: (p) => ingestWithEnv({ ...p, source: "webhook" }),
    });
  } catch (err) {
    if (err instanceof IngestError) return Response.json({ error: err.message }, { status: 400 });
    console.error("[webhook] error", err);
    const classified = classifyApiError(err, "Error interno al ingerir");
    return Response.json({ error: classified.message, code: classified.code }, { status: classified.status });
  }
}
