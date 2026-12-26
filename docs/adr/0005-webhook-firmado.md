# ADR 0005 · Webhook de ingesta firmado

- Estado: aceptado
- Fecha: 2026-12-21

## Decisión
- `POST /api/webhooks/ingest` exige `x-orlis-signature: sha256=<hex>`, HMAC-SHA256 con `WEBHOOK_SECRET` sobre `${timestamp}.${cuerpo}`.
- `x-orlis-timestamp` (segundos Unix) debe estar dentro de `WEBHOOK_TOLERANCE_SECONDS` (default 300). Como el timestamp va firmado, no se puede reutilizar una firma vieja cambiando la fecha.
- **Anti-replay**: `x-orlis-delivery-id` se inserta en `webhook_deliveries` (clave primaria). Un id repetido responde `409`.
- Comparación en tiempo constante (`timingSafeEqual`). Sin `WEBHOOK_SECRET`, el endpoint responde `503` (deshabilitado por defecto).
- El payload se valida con zod: `ownerEmail`, `title` y exactamente uno de `text` o `contentBase64`.

## Consecuencias
- El delivery id se registra antes de ingerir, así dos entregas simultáneas con el mismo id no duplican el documento.
- Si la ingesta falla, el delivery id se libera y el emisor puede reintentar con el mismo id (actualizado el 2026-12-25; antes hacía falta un id nuevo). El reintento también debe tener un timestamp dentro de la ventana.
- Si el proceso se cae a mitad de la ingesta o la base no responde al liberar, el id queda registrado y hay que reintentar con uno nuevo.
