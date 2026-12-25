/**
 * Normalización y tokenización simples (español/inglés), compartidas por el
 * embedding local por hashing y por el LLM simulado.
 */

const STOPWORDS = new Set(
  (
    "a al algo algun alguna algunas alguno algunos ante antes aqui asi aun cada como con contra cual cuales cuando cuanto cuantos cuanta cuantas de del desde donde dos el ella ellas ellos en entre era es esa esas ese eso esos esta estas este esto estos fue fueron ha han hasta hay la las le les lo los mas me mi mis mucho muy nada ni no nos nosotros o os otra otro para pero poco por porque que quien quienes se ser si sin sobre son su sus tambien tan tanto te tiene tienen todo todos tu tus un una unas uno unos y ya yo " +
    "the an and are as at be by for from has have how in is it its of on or that the this to was were what when where which who why will with does do can"
  ).split(/\s+/),
);

export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Raíz muy simple: primeras 6 letras (vacaciones/vacación → "vacaci"). */
export function stem(token: string): string {
  if (/^\d+$/.test(token)) return token;
  return token.length > 6 ? token.slice(0, 6) : token;
}

/** Tokens de contenido (sin stopwords), ya normalizados y con raíz. */
export function contentTokens(text: string): string[] {
  const out: string[] = [];
  for (const raw of normalize(text).split(/[^a-z0-9]+/)) {
    if (!raw) continue;
    const isNumber = /^\d+$/.test(raw);
    if (!isNumber && raw.length < 3) continue;
    if (STOPWORDS.has(raw)) continue;
    out.push(stem(raw));
  }
  return out;
}

/** Ajusta `end` para no partir un par sustituto (emoji): Postgres rechaza en JSON una mitad suelta. */
export function safeCutIndex(text: string, end: number): number {
  if (end <= 0 || end >= text.length) return end;
  return /[\uD800-\uDBFF]/.test(text[end - 1]) && /[\uDC00-\uDFFF]/.test(text[end]) ? end - 1 : end;
}

/**
 * Decodifica un archivo de texto: UTF-16 si trae BOM, si no UTF-8 y, si no es UTF-8 válido,
 * Windows-1252 (los .txt de Windows en español). Mismo criterio que el servicio Python.
 */
export function decodeText(data: Uint8Array): string {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder("utf-16le").decode(data);
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder("utf-16be").decode(data);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return new TextDecoder("windows-1252").decode(data);
  }
}

export function splitSentences(text: string): string[] {
  // Primero por líneas (encabezados markdown, viñetas), luego por fin de oración.
  return text
    .split(/\n+/)
    .flatMap((line) => line.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡0-9"(])/u))
    .map((s) => s.trim())
    .filter(Boolean);
}
