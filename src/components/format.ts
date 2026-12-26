/** El servidor suele correr en UTC: sin zona explícita las fechas saldrían 3 horas adelantadas. */
export function formatDateTime(d: Date): string {
  return d.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });
}

export function formatUsd(v: number | null): string {
  if (v === null) return "desconocido";
  if (v === 0) return "US$ 0";
  return v < 0.01 ? `US$ ${v.toFixed(6)}` : `US$ ${v.toFixed(4)}`;
}
