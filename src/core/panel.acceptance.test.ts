// Ticket 403 · Costura do Core: totais por mês (critérios 2, 3 e 5) e Feedbacks recentes (critério 7).
// Dados só numa pasta temporária (vitest.config.ts aponta o tmpdir para .tmp/).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio, type Portfolio } from "./index.ts";

let dataDir: string;
let p: Portfolio;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-403-core-"));
  p = openPortfolio({ dataDir, migration: "apply" });
});
afterEach(() => {
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const month = (year: number, m: number) => p.dashboard(year).months[m - 1];

describe("403 · Seu ano, mês a mês", () => {
  it("Critério 1 e 3 · sem registros, devolve os 12 meses de janeiro a dezembro, todos com 0", () => {
    const months = p.dashboard(2026).months;
    expect(months.map((m) => m.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const m of months) expect(m).toMatchObject({ total: 0, deliveries: 0, outcomes: 0, feedbacks: 0, courses: 0 });
    for (const m of months) expect(m.items).toEqual([]);
  });

  it("Critério 2 · conta cada tipo pela data dele; Curso pela conclusão, e Em andamento não entra", () => {
    p.deliveries.create({ date: "2026-03-02", title: "Entrega A" });
    p.deliveries.create({ date: "2026-03-20", title: "Entrega B" });
    p.outcomes.create({ date: "2026-03-05", description: "Resultado A" });
    p.feedbacks.create({ date: "2026-03-10", said: "Mandou bem", type: "praise" });
    p.courses.create({ name: "Curso feito", status: "completed", completedOn: "2026-03-15" });
    p.courses.create({ name: "Curso em andamento", status: "in_progress" });
    p.deliveries.create({ date: "2025-03-02", title: "Outro ano" });
    p.deliveries.create({ date: "2026-04-01", title: "Abril" });

    expect(month(2026, 3)).toMatchObject({ total: 5, deliveries: 2, outcomes: 1, feedbacks: 1, courses: 1 });
    expect(month(2026, 4)).toMatchObject({ total: 1, deliveries: 1 });
    expect(month(2025, 3)).toMatchObject({ total: 1, deliveries: 1 });
    expect(month(2026, 2)?.total).toBe(0);
  });

  it("Critério 4 · a lista do mês traz tipo, texto e dia, do mais recente ao mais antigo", () => {
    p.deliveries.create({ date: "2026-05-02", title: "Primeira" });
    p.feedbacks.create({ date: "2026-05-30", said: "Ótima apresentação", type: "praise" });
    p.courses.create({ name: "TypeScript", status: "completed", completedOn: "2026-05-15" });

    expect(month(2026, 5)?.items.map(({ kind, text, date }) => ({ kind, text, date }))).toEqual([
      { kind: "feedback", text: "Ótima apresentação", date: "2026-05-30" },
      { kind: "course", text: "TypeScript", date: "2026-05-15" },
      { kind: "delivery", text: "Primeira", date: "2026-05-02" },
    ]);
  });

  it("Critério 5 · o que está na Lixeira não conta nem aparece; restaurar volta a contar", () => {
    const d = p.deliveries.create({ date: "2026-06-10", title: "Vai e volta" });
    const f = p.feedbacks.create({ date: "2026-06-11", said: "Apagado", type: "improvement" });
    p.deliveries.create({ date: "2026-06-12", title: "Fica" });
    p.deliveries.remove(d.id);
    p.feedbacks.remove(f.id);

    expect(month(2026, 6)).toMatchObject({ total: 1, deliveries: 1, feedbacks: 0 });
    expect(month(2026, 6)?.items.map((i) => i.text)).toEqual(["Fica"]);

    p.trash.restore("delivery", d.id);
    expect(month(2026, 6)).toMatchObject({ total: 2, deliveries: 2 });
  });
});

describe("403 · Feedbacks recentes", () => {
  it("Critério 7 · os 5 mais recentes, sem filtro de ano e sem a Lixeira", () => {
    const dates = ["2024-01-01", "2025-06-01", "2026-01-01", "2026-02-01", "2026-03-01", "2026-04-01"];
    for (const date of dates) p.feedbacks.create({ date, said: `Dito em ${date}`, giver: "Ana", type: "praise" });
    const gone = p.feedbacks.create({ date: "2026-12-01", said: "Na Lixeira", type: "improvement" });
    p.feedbacks.remove(gone.id);

    const recent = p.dashboard(2020).recentFeedbacks;
    expect(recent.map((f) => f.date)).toEqual(["2026-04-01", "2026-03-01", "2026-02-01", "2026-01-01", "2025-06-01"]);
    expect(recent[0]).toMatchObject({ type: "praise", giver: "Ana", said: "Dito em 2026-04-01" });
  });

  it("Critério 7 · sem Feedback, a lista vem vazia", () => {
    expect(p.dashboard(2026).recentFeedbacks).toEqual([]);
  });
});
