import { describe, expect, it, vi } from "vitest";
import { IngestError } from "@/lib/errors";
import { handleIngestWebhook, type WebhookDeps } from "@/lib/webhook/handler";
import {
  DELIVERY_HEADER,
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  signPayload,
  verifySignature,
} from "@/lib/webhook/signature";

const SECRET = "secreto-de-prueba";
const NOW = 1_800_000_000;

describe("verifySignature", () => {
  const body = '{"hola":"mundo"}';
  const ts = String(NOW);

  it("acepta una firma válida dentro de la ventana", () => {
    const signature = signPayload(SECRET, ts, body);
    expect(verifySignature({ secret: SECRET, body, signature, timestamp: ts, toleranceSeconds: 300, nowSeconds: NOW + 10 })).toEqual({ ok: true });
  });

  it("rechaza cuerpo alterado, secreto incorrecto y headers faltantes", () => {
    const signature = signPayload(SECRET, ts, body);
    const base = { secret: SECRET, timestamp: ts, toleranceSeconds: 300, nowSeconds: NOW };
    expect(verifySignature({ ...base, body: body + " ", signature })).toMatchObject({ ok: false, reason: "bad-signature" });
    expect(verifySignature({ ...base, secret: "otro", body, signature })).toMatchObject({ ok: false, reason: "bad-signature" });
    expect(verifySignature({ ...base, body, signature: null })).toMatchObject({ ok: false, reason: "missing-headers" });
    expect(verifySignature({ ...base, body, signature: "sha256=abc" })).toMatchObject({ ok: false, reason: "bad-signature" });
  });

  it("rechaza timestamps fuera de la ventana (replay tardío)", () => {
    const signature = signPayload(SECRET, ts, body);
    expect(
      verifySignature({ secret: SECRET, body, signature, timestamp: ts, toleranceSeconds: 300, nowSeconds: NOW + 301 }),
    ).toMatchObject({ ok: false, reason: "expired" });
  });

  it("no permite reutilizar la firma con otro timestamp", () => {
    const signature = signPayload(SECRET, ts, body);
    const other = String(NOW + 5);
    expect(
      verifySignature({ secret: SECRET, body, signature, timestamp: other, toleranceSeconds: 300, nowSeconds: NOW }),
    ).toMatchObject({ ok: false, reason: "bad-signature" });
  });
});

describe("handleIngestWebhook", () => {
  function makeRequest(payload: unknown, opts: { deliveryId?: string; secret?: string; ts?: number } = {}) {
    const body = JSON.stringify(payload);
    const ts = String(opts.ts ?? NOW);
    return new Request("http://localhost/api/webhooks/ingest", {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        [SIGNATURE_HEADER]: signPayload(opts.secret ?? SECRET, ts, body),
        [TIMESTAMP_HEADER]: ts,
        [DELIVERY_HEADER]: opts.deliveryId ?? "delivery-0001",
      },
    });
  }

  function makeDeps(overrides: Partial<WebhookDeps> = {}): WebhookDeps {
    const seen = new Set<string>();
    return {
      secret: SECRET,
      toleranceSeconds: 300,
      nowSeconds: NOW,
      registerDelivery: async (id) => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      },
      releaseDelivery: async (id) => {
        seen.delete(id);
      },
      ingest: vi.fn(async () => ({ documentId: "doc-1", chunkCount: 3 })),
      ...overrides,
    };
  }

  const payload = { ownerEmail: "Ana@Example.com", title: "Notas", text: "# Notas\n\nContenido." };

  it("ingiere un documento con firma válida", async () => {
    const deps = makeDeps();
    const res = await handleIngestWebhook(makeRequest(payload), deps);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ ok: true, documentId: "doc-1", chunkCount: 3 });
    expect(deps.ingest).toHaveBeenCalledWith(
      expect.objectContaining({ ownerEmail: "ana@example.com", title: "Notas", mimeType: "text/markdown" }),
    );
  });

  it("rechaza la misma entrega dos veces (replay)", async () => {
    const deps = makeDeps();
    expect((await handleIngestWebhook(makeRequest(payload), deps)).status).toBe(201);
    expect((await handleIngestWebhook(makeRequest(payload), deps)).status).toBe(409);
    expect(deps.ingest).toHaveBeenCalledTimes(1);
  });

  it("si la ingesta falla libera el delivery id y permite reintentar con el mismo", async () => {
    const ingest = vi
      .fn<WebhookDeps["ingest"]>()
      .mockRejectedValueOnce(new IngestError("PDF inválido"))
      .mockResolvedValue({ documentId: "doc-1", chunkCount: 3 });
    const deps = makeDeps({ ingest });
    await expect(handleIngestWebhook(makeRequest(payload), deps)).rejects.toThrow("PDF inválido");
    expect((await handleIngestWebhook(makeRequest(payload), deps)).status).toBe(201);
    expect((await handleIngestWebhook(makeRequest(payload), deps)).status).toBe(409);
    expect(ingest).toHaveBeenCalledTimes(2);
  });

  it("si además falla la liberación, propaga el error original de la ingesta", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const deps = makeDeps({
      ingest: async () => {
        throw new IngestError("PDF inválido");
      },
      releaseDelivery: async () => {
        throw new Error("DB caída");
      },
    });
    await expect(handleIngestWebhook(makeRequest(payload), deps)).rejects.toThrow("PDF inválido");
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("un replay rechazado no libera el delivery id original", async () => {
    const releaseDelivery = vi.fn(async () => {});
    const deps = makeDeps({ releaseDelivery });
    await handleIngestWebhook(makeRequest(payload), deps);
    expect((await handleIngestWebhook(makeRequest(payload), deps)).status).toBe(409);
    expect(releaseDelivery).not.toHaveBeenCalled();
  });

  it("responde 401 con firma inválida y no ingiere", async () => {
    const deps = makeDeps();
    const res = await handleIngestWebhook(makeRequest(payload, { secret: "malo" }), deps);
    expect(res.status).toBe(401);
    expect(deps.ingest).not.toHaveBeenCalled();
  });

  it("responde 503 si no hay secreto configurado", async () => {
    const res = await handleIngestWebhook(makeRequest(payload), makeDeps({ secret: undefined }));
    expect(res.status).toBe(503);
  });

  it("valida el payload", async () => {
    const res = await handleIngestWebhook(makeRequest({ ownerEmail: "no-es-email", title: "x", text: "y" }), makeDeps());
    expect(res.status).toBe(400);
    const both = await handleIngestWebhook(
      makeRequest({ ...payload, contentBase64: "AAAA" }, { deliveryId: "delivery-0002" }),
      makeDeps(),
    );
    expect(both.status).toBe(400);
  });
});
