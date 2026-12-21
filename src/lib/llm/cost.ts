/** Costo a partir de precios por millón de tokens. Devuelve null si falta cualquier dato. */
export function costFromPricing(
  inputTokens: number | null,
  outputTokens: number | null,
  priceInputPerMTok: number | null,
  priceOutputPerMTok: number | null,
): number | null {
  if (inputTokens === null || outputTokens === null) return null;
  if (priceInputPerMTok === null || priceOutputPerMTok === null) return null;
  return (inputTokens * priceInputPerMTok + outputTokens * priceOutputPerMTok) / 1_000_000;
}
