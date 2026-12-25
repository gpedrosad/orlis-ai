import { z } from "zod";
import { DELIVERY_HEADER, SIGNATURE_HEADER, TIMESTAMP_HEADER, verifySignature } from "./signature";

export const webhookPayloadSchema = z
  .object({
    ownerEmail: z.email(),
    title: z.string().trim().min(1).max(200),
    /** Texto plano o markdown. */
    text: z.string().min(1).optional(),
    /** Alternativa: archivo (p. ej. PDF) en base64. */
    contentBase64: z.string().min(1).optional(),
    mimeType: z.string().optional(),
    filename: z.string().max(200).optional(),
  })
  .refine((p) => Boolean(p.text) !== Boolean(p.contentBase64), {
    message: "Enviá exactamente uno de: text o contentBase64",
  });

export type WebhookPayload = z.infer<typeof webhookPayloadSchema>;

export interface WebhookDeps {
  secret: string | undefined;
  toleranceSeconds: number;
  /** Devuelve false si el delivery id ya se había recibido (replay). */
  registerDelivery: (deliveryId: string) => Promise<boolean>;
  /** Libera el delivery id cuando la ingesta falló, para que el emisor pueda reintentar con el mismo. */
  releaseDelivery: (deliveryId: string) => Promise<void>;
  ingest: (p: {
    ownerEmail: string;
    title: string;
    filename: string;
    mimeType: string;
    data: Uint8Array;
  }) => Promise<{ documentId: string; chunkCount: number }>;
  nowSeconds?: number;
}

const json = (status: number, body: unknown) => Response.json(body, { status });

/**
 * Webhook firmado de entrada. Orden de validación: secreto configurado →
 * firma y ventana de tiempo → payload → delivery id único (anti-replay) → ingesta.
 * Si la ingesta falla no se guardó nada: se libera el delivery id y se propaga el error.
 */
export async function handleIngestWebhook(req: Request, deps: WebhookDeps): Promise<Response> {
  if (!deps.secret) return json(503, { error: "Webhook deshabilitado: falta WEBHOOK_SECRET" });

  const body = await req.text();
  const verification = verifySignature({
    secret: deps.secret,
    body,
    signature: req.headers.get(SIGNATURE_HEADER),
    timestamp: req.headers.get(TIMESTAMP_HEADER),
    toleranceSeconds: deps.toleranceSeconds,
    nowSeconds: deps.nowSeconds,
  });
  if (!verification.ok) return json(401, { error: "Firma inválida", reason: verification.reason });

  const deliveryId = req.headers.get(DELIVERY_HEADER);
  if (!deliveryId || !/^[A-Za-z0-9._:-]{8,128}$/.test(deliveryId)) {
    return json(400, { error: `Falta o es inválido el header ${DELIVERY_HEADER}` });
  }

  let parsed: WebhookPayload;
  try {
    const result = webhookPayloadSchema.safeParse(JSON.parse(body));
    if (!result.success) return json(400, { error: "Payload inválido", issues: result.error.issues });
    parsed = result.data;
  } catch {
    return json(400, { error: "El cuerpo no es JSON válido" });
  }

  if (!(await deps.registerDelivery(deliveryId))) {
    return json(409, { error: "Entrega duplicada (replay)", deliveryId });
  }

  const data = parsed.text
    ? new TextEncoder().encode(parsed.text)
    : new Uint8Array(Buffer.from(parsed.contentBase64 ?? "", "base64"));
  const mimeType = parsed.text ? "text/markdown" : (parsed.mimeType ?? "application/pdf");
  let result: { documentId: string; chunkCount: number };
  try {
    result = await deps.ingest({
      ownerEmail: parsed.ownerEmail.toLowerCase(),
      title: parsed.title,
      filename: parsed.filename ?? (parsed.text ? "webhook.md" : "webhook.pdf"),
      mimeType,
      data,
    });
  } catch (err) {
    try {
      await deps.releaseDelivery(deliveryId);
    } catch (releaseErr) {
      // El error que importa informar es el de la ingesta.
      console.error("[webhook] no se pudo liberar el delivery id", releaseErr);
    }
    throw err;
  }
  return json(201, { ok: true, deliveryId, ...result });
}
