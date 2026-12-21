import { normalize } from "@/lib/text";

export interface EvalCase {
  id: string;
  question: string;
  /** Fragmentos que la respuesta debe contener (sin tildes ni mayúsculas). */
  mustInclude?: string[];
  /** Nombre de archivo en evals/docs que debe recuperarse y citarse. */
  source?: string;
  /** La pregunta no se puede responder con los documentos: no debe citar nada. */
  expectNoAnswer?: boolean;
}

export interface EvalObservation {
  answer: string;
  /** Títulos (nombres de archivo) de los documentos recuperados, en orden. */
  retrievedTitles: string[];
  /** Títulos de los documentos efectivamente citados en la respuesta. */
  citedTitles: string[];
}

export interface EvalScore {
  id: string;
  pass: boolean;
  retrievalHit: boolean | null;
  answerCorrect: boolean;
  citationCorrect: boolean | null;
  missing: string[];
}

export function scoreCase(c: EvalCase, o: EvalObservation): EvalScore {
  if (c.expectNoAnswer) {
    const ok = o.citedTitles.length === 0;
    return { id: c.id, pass: ok, retrievalHit: null, answerCorrect: ok, citationCorrect: null, missing: [] };
  }
  const answer = normalize(o.answer);
  const missing = (c.mustInclude ?? []).filter((k) => !answer.includes(normalize(k)));
  const retrievalHit = c.source ? o.retrievedTitles.includes(c.source) : null;
  const citationCorrect = c.source ? o.citedTitles.includes(c.source) : null;
  const answerCorrect = missing.length === 0;
  return {
    id: c.id,
    pass: answerCorrect && retrievalHit !== false && citationCorrect !== false,
    retrievalHit,
    answerCorrect,
    citationCorrect,
    missing,
  };
}

export function aggregate(scores: EvalScore[]) {
  const rate = (xs: (boolean | null)[]) => {
    const vals = xs.filter((x): x is boolean => x !== null);
    return vals.length ? vals.filter(Boolean).length / vals.length : null;
  };
  return {
    total: scores.length,
    passed: scores.filter((s) => s.pass).length,
    passRate: rate(scores.map((s) => s.pass)) ?? 0,
    retrievalHitRate: rate(scores.map((s) => s.retrievalHit)),
    answerAccuracy: rate(scores.map((s) => s.answerCorrect)),
    citationAccuracy: rate(scores.map((s) => s.citationCorrect)),
  };
}
