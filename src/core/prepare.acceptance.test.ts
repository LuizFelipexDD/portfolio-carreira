// Ticket 801 · "Preparar 1:1" no core: período padrão, trocas de período, Entregas e Feedbacks do período, Lixeira.
// Dados só numa pasta temporária (vitest.config.ts aponta o tmpdir para .tmp/). "Hoje" fixo: 2026-12-14.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isValidationError, openPortfolio, type Portfolio, type PrepareQuery } from "./index.ts";
import { nextDay, periodRange, threeMonthsBefore } from "./prepare.ts";

const TODAY = "2026-12-14";
let dataDir: string;
let p: Portfolio;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-801-core-"));
  p = openPortfolio({ dataDir, migration: "apply" });
});
afterEach(() => {
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const prepare = (query: PrepareQuery = {}, today = TODAY) => p.prepare(query, today);
const fieldsOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (isValidationError(error)) return error.fields;
    throw error;
  }
  throw new Error("não lançou ValidationError");
};

describe("801 · Contas de datas", () => {
  it("dia seguinte e 3 meses antes, sem fuso; dia 31 vira o último dia do mês", () => {
    expect(nextDay("2026-06-30")).toBe("2026-07-01");
    expect(nextDay("2025-12-31")).toBe("2026-01-01");
    expect(threeMonthsBefore("2026-12-14")).toBe("2026-09-14");
    expect(threeMonthsBefore("2026-05-31")).toBe("2026-02-28");
    expect(threeMonthsBefore("2026-02-15")).toBe("2025-11-15");
  });

  it("frase do período por extenso; ano nas duas pontas só quando muda", () => {
    expect(periodRange("2026-07-01", "2026-12-14")).toBe("De 1 de julho a 14 de dezembro de 2026");
    expect(periodRange("2025-12-01", "2026-01-31")).toBe("De 1 de dezembro de 2025 a 31 de janeiro de 2026");
  });
});

describe("801 · Período", () => {
  it("Critério 1 · padrão: do dia seguinte ao maior 'Até' antes de hoje até hoje, com o motivo", () => {
    p.appraisals.create({ cycle: "2025-S2", periodStart: "2025-07-01", periodEnd: "2025-12-31" });
    const s1 = p.appraisals.create({ cycle: "2026-S1", periodStart: "2026-01-01", periodEnd: "2026-06-30" });
    p.appraisals.create({ cycle: "2026-S2 em curso", periodStart: "2026-07-01", periodEnd: "2026-12-31" });
    const r = prepare();
    expect(r.period).toEqual({
      kind: "since-appraisal",
      from: "2026-07-01",
      to: TODAY,
      appraisalId: s1.id,
      range: "De 1 de julho a 14 de dezembro de 2026",
      label: "De 1 de julho a 14 de dezembro de 2026, desde a Avaliação 2026-S1.",
    });
    expect(r.sinceAppraisalAvailable).toBe(true);
  });

  it("Critério 2 · sem Avaliação com 'Até' (ou só na Lixeira): últimos 3 meses", () => {
    p.appraisals.create({ cycle: "Sem datas" });
    const gone = p.appraisals.create({ cycle: "Apagada", periodStart: "2026-01-01", periodEnd: "2026-06-30" });
    p.appraisals.remove(gone.id);
    const r = prepare();
    expect(r.period).toMatchObject({ kind: "last-3-months", from: "2026-09-14", to: TODAY, appraisalId: null });
    expect(r.period.label).toBe("De 14 de setembro a 14 de dezembro de 2026, os últimos 3 meses.");
    expect(r.sinceAppraisalAvailable).toBe(false);
    expect(r.appraisals.map((a) => a.cycle)).toEqual(["Sem datas"]);
  });

  it("Critério 3 · Uma Avaliação usa o 'De' e o 'Até' dela; datas escolhidas valem como vêm", () => {
    const s1 = p.appraisals.create({ cycle: "2026-S1", periodStart: "2026-01-01", periodEnd: "2026-06-30" });
    expect(prepare({ period: "appraisal", appraisalId: String(s1.id) }).period).toMatchObject({
      kind: "appraisal",
      from: "2026-01-01",
      to: "2026-06-30",
      label: "De 1 de janeiro a 30 de junho de 2026, o período da Avaliação 2026-S1.",
    });
    expect(prepare({ period: "dates", from: "2025-12-01", to: "2026-01-31" }).period.label).toBe(
      "De 1 de dezembro de 2025 a 31 de janeiro de 2026, as datas que você escolheu.",
    );
    expect(prepare({ period: "last-3-months" }).period.kind).toBe("last-3-months");
  });

  it("Critério 3 · erros em português por campo: 'Até' antes de 'De', data que não existe, Avaliação sem datas", () => {
    const noDates = p.appraisals.create({ cycle: "Sem datas" });
    expect(fieldsOf(() => prepare({ period: "dates", from: "2026-05-10", to: "2026-05-01" }))).toEqual({
      to: "A data “Até” vem antes da data “De”.",
    });
    expect(fieldsOf(() => prepare({ period: "dates", from: "2026-02-30", to: "2026-03-01" }))).toEqual({
      from: "Escolha uma data que exista.",
    });
    expect(fieldsOf(() => prepare({ period: "appraisal", appraisalId: String(noDates.id) }))).toEqual({
      appraisalId: "Esta Avaliação não tem as datas “De” e “Até”.",
    });
    expect(fieldsOf(() => prepare({ period: "appraisal", appraisalId: "999" }))).toEqual({
      appraisalId: "Escolha uma Avaliação.",
    });
    expect(fieldsOf(() => prepare({ period: "semana" }))).toEqual({ period: "Escolha um dos períodos." });
  });
});

describe("801 · O que aparece no período", () => {
  it("Critérios 4 a 7 · Entregas e Feedbacks do período, mais recentes primeiro, separados por tipo, sem a Lixeira", () => {
    p.deliveries.create({ date: "2026-11-01", title: "Sem Resultado" });
    p.deliveries.create({ date: "2026-12-07", title: "Deploy", result: "Metade do tempo", resultMetric: "40%\n2 h" });
    p.deliveries.create({ date: "2026-09-13", title: "Fora do período" });
    const gone = p.deliveries.create({ date: "2026-10-01", title: "Na Lixeira" });
    p.deliveries.remove(gone.id);
    p.feedbacks.create({
      date: "2026-11-20",
      type: "praise",
      said: "Ótima clareza",
      title: "Trimestre",
      giver: "Tschumi",
      context: "one_on_one",
    });
    p.feedbacks.create({ date: "2026-09-14", type: "praise", said: "Na ponta do período" });
    const gf = p.feedbacks.create({ date: "2026-10-10", type: "improvement", said: "Apagado" });
    p.feedbacks.remove(gf.id);

    const r = prepare();
    expect(r.period.from).toBe("2026-09-14");
    expect(r.deliveries.map((d) => d.title)).toEqual(["Deploy", "Sem Resultado"]);
    expect(r.deliveries[0]).toMatchObject({ date: "2026-12-07", result: "Metade do tempo", resultMetric: "40%\n2 h" });
    expect(r.deliveries[1]).toMatchObject({ result: null, resultMetric: null });
    expect(r.praises.map((f) => f.said)).toEqual(["Ótima clareza", "Na ponta do período"]);
    expect(r.praises[0]).toEqual(
      expect.objectContaining({ title: "Trimestre", giver: "Tschumi", context: "one_on_one", date: "2026-11-20" }),
    );
    expect(r.praises[0]).not.toHaveProperty("type");
    expect(r.improvements).toEqual([]);
    expect(r.counts).toEqual({ deliveries: 2, praises: 2, improvements: 0, courses: 0, actions: 0 });
  });

  it("Critério 8 · ler não grava nada", () => {
    p.deliveries.create({ date: "2026-12-01", title: "Fica igual" });
    const before = JSON.stringify(p.deliveries.list());
    prepare();
    prepare({ period: "dates", from: "2026-01-01", to: "2026-12-31" });
    expect(JSON.stringify(p.deliveries.list())).toBe(before);
    expect(p.appraisals.list()).toEqual([]);
  });
});
