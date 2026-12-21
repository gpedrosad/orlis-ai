import { describe, expect, it } from "vitest";
import { aggregate, scoreCase } from "@/lib/evals/scoring";

describe("scoring de evals", () => {
  it("exige contenido, recuperación y cita del documento esperado", () => {
    const c = { id: "a", question: "?", mustInclude: ["24 meses"], source: "ficha.md" };
    expect(scoreCase(c, { answer: "Es de 24 Meses [1]", retrievedTitles: ["ficha.md"], citedTitles: ["ficha.md"] }).pass).toBe(true);
    const wrongCite = scoreCase(c, { answer: "24 meses [2]", retrievedTitles: ["ficha.md", "otra.md"], citedTitles: ["otra.md"] });
    expect(wrongCite).toMatchObject({ pass: false, citationCorrect: false });
    expect(scoreCase(c, { answer: "12 meses", retrievedTitles: ["ficha.md"], citedTitles: ["ficha.md"] }).missing).toEqual(["24 meses"]);
  });

  it("compara sin tildes y evalúa preguntas sin respuesta", () => {
    expect(scoreCase({ id: "b", question: "?", mustInclude: ["5 años"] }, { answer: "5 anos", retrievedTitles: [], citedTitles: [] }).pass).toBe(true);
    const none = { id: "c", question: "?", expectNoAnswer: true };
    expect(scoreCase(none, { answer: "No sé", retrievedTitles: ["x"], citedTitles: [] }).pass).toBe(true);
    expect(scoreCase(none, { answer: "Inventado [1]", retrievedTitles: ["x"], citedTitles: ["x"] }).pass).toBe(false);
  });

  it("agrega tasas ignorando métricas no aplicables", () => {
    const s = aggregate([
      { id: "a", pass: true, retrievalHit: true, answerCorrect: true, citationCorrect: true, missing: [] },
      { id: "b", pass: false, retrievalHit: false, answerCorrect: false, citationCorrect: false, missing: ["x"] },
      { id: "c", pass: true, retrievalHit: null, answerCorrect: true, citationCorrect: null, missing: [] },
    ]);
    expect(s).toMatchObject({ total: 3, passed: 2, retrievalHitRate: 0.5, citationAccuracy: 0.5 });
    expect(s.passRate).toBeCloseTo(2 / 3);
  });
});
