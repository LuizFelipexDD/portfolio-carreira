// Ticket 602 · Testes de aceitação na costura do Core (escritos ANTES do código; ticket de risco).
// Contrato em docs/specs/tests/602.md: portfolio.appraisals.{create,list,update,remove}, Lixeira com kind "appraisal"
// (título = ciclo), dashboard(year).lastAppraisal = { cycle, grade } | null, ordem COALESCE(period_end, period_start,
// data de criação) DESC, id DESC, ciclo repetido permitido, "Até" antes de "De" é erro de validação.
// Dados só numa pasta temporária (vitest.config.ts aponta o tmpdir para .tmp/).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidationError, openPortfolio, type Portfolio, TRASH_RETENTION_DAYS } from "./index.ts";

const DAY = 24 * 60 * 60 * 1000;
const RANGE_MESSAGE = "A data “Até” vem antes da data “De”.";

type Appraisal = {
  id: number;
  cycle: string;
  periodStart: string | null;
  periodEnd: string | null;
  grade: string | null;
  strengths: string | null;
  improvements: string | null;
  summary: string | null;
  createdAt: string;
  updatedAt: string;
};
type Appraisals = {
  create(input: unknown): Appraisal;
  list(): Appraisal[];
  update(id: number, input: unknown): Appraisal | null;
  remove(id: number): boolean;
};

let dataDir: string;
let p: Portfolio;
/** O tipo do core ainda não tem appraisals; o acesso fica num ponto só para o teste falhar pelo motivo certo. */
const ap = () => (p as unknown as { appraisals: Appraisals }).appraisals;
const last = (year = 2026) => (p.dashboard(year) as unknown as { lastAppraisal: unknown }).lastAppraisal;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-602-core-"));
  p = openPortfolio({ dataDir });
});
afterEach(() => {
  vi.useRealTimers();
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

function fieldsOf(fn: () => unknown): Record<string, string> {
  try {
    fn();
  } catch (error) {
    if (isValidationError(error)) return error.fields;
    throw error;
  }
  throw new Error("esperava ValidationError");
}
function rawRow(id: number) {
  const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
  try {
    return db.prepare("SELECT * FROM appraisal WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  } finally {
    db.close();
  }
}
const inTrash = (id: number) => p.trash.list().find((i) => (i.kind as string) === "appraisal" && i.id === id);
const cycles = () =>
  ap()
    .list()
    .map((a) => a.cycle);

describe("602 · Core · Avaliações", () => {
  it("Critério 1 · Com ciclo, período, conceito e textos, grava tudo, trima o ciclo e entra na lista", () => {
    const a = ap().create({
      cycle: "  Avaliação 2026-S1 ",
      periodStart: "2026-01-01",
      periodEnd: "2026-06-30",
      grade: "Acima",
      strengths: "Entrega com qualidade",
      improvements: "Delegar mais",
      summary: "Bom semestre",
    });
    expect(a).toMatchObject({
      cycle: "Avaliação 2026-S1",
      periodStart: "2026-01-01",
      periodEnd: "2026-06-30",
      grade: "Acima",
      strengths: "Entrega com qualidade",
      improvements: "Delegar mais",
      summary: "Bom semestre",
    });
    expect(typeof a.id).toBe("number");
    expect(
      ap()
        .list()
        .map((x) => x.id),
    ).toEqual([a.id]);
    expect(rawRow(a.id)).toMatchObject({ cycle: "Avaliação 2026-S1", deleted_at: null });
  });

  it("Critério 1 · Só o ciclo é obrigatório: o resto fica null (texto vazio também vira null)", () => {
    const a = ap().create({ cycle: "Só ciclo", grade: "  ", summary: "" });
    expect(a).toMatchObject({
      cycle: "Só ciclo",
      periodStart: null,
      periodEnd: null,
      grade: null,
      strengths: null,
      improvements: null,
      summary: null,
    });
  });

  it("Critério 1 · Ciclo vazio, só espaços, ausente ou fora de texto dá erro em português em fields", () => {
    for (const cycle of ["", "   ", undefined, null, 7]) {
      const fields = fieldsOf(() => ap().create({ cycle }));
      expect(Object.values(fields), String(cycle)).toContain("Escreva o ciclo da Avaliação.");
    }
    expect(ap().list()).toEqual([]);
  });

  it("Regra · Limites: ciclo até 200 caracteres e textos até 5.000; no limite grava, acima dá erro", () => {
    expect(ap().create({ cycle: "c".repeat(200), summary: "s".repeat(5000) }).cycle).toHaveLength(200);
    expect(Object.keys(fieldsOf(() => ap().create({ cycle: "c".repeat(201) })))).toContain("cycle");
    for (const field of ["strengths", "improvements", "summary"]) {
      expect(Object.keys(fieldsOf(() => ap().create({ cycle: "X", [field]: "t".repeat(5001) }))), field).toContain(
        field,
      );
    }
    expect(ap().list()).toHaveLength(1);
  });

  it("Regra · Datas que não existem dão erro (De e Até); data certa grava", () => {
    for (const field of ["periodStart", "periodEnd"]) {
      for (const bad of ["2026-02-30", "ontem", "2026-13-01"]) {
        expect(Object.keys(fieldsOf(() => ap().create({ cycle: "X", [field]: bad }))), `${field} ${bad}`).toContain(
          field,
        );
      }
    }
    expect(ap().list()).toEqual([]);
  });

  it("Regra · 'Até' antes de 'De' é erro de validação com a frase do Designer; igual ou só um dos dois vale", () => {
    const fields = fieldsOf(() => ap().create({ cycle: "X", periodStart: "2026-06-30", periodEnd: "2026-01-01" }));
    expect(Object.values(fields)).toContain(RANGE_MESSAGE);
    expect(ap().list()).toEqual([]);
    expect(ap().create({ cycle: "Mesmo dia", periodStart: "2026-06-30", periodEnd: "2026-06-30" }).id).toBeGreaterThan(
      0,
    );
    expect(ap().create({ cycle: "Só De", periodStart: "2026-06-30" }).periodEnd).toBeNull();
    expect(ap().create({ cycle: "Só Até", periodEnd: "2026-01-01" }).periodStart).toBeNull();
  });

  it("Regra · Editar com 'Até' antes de 'De' também falha e não muda nada", () => {
    const a = ap().create({ cycle: "Ciclo", periodStart: "2026-01-01", periodEnd: "2026-06-30" });
    const fields = fieldsOf(() =>
      ap().update(a.id, { cycle: "Ciclo", periodStart: "2026-07-01", periodEnd: "2026-06-30" }),
    );
    expect(Object.values(fields)).toContain(RANGE_MESSAGE);
    expect(ap().list()[0]).toMatchObject({ periodStart: "2026-01-01", periodEnd: "2026-06-30" });
  });

  it("Regra · Ordem: 'Até', senão 'De', senão a data do registro, da mais recente à mais antiga; empate pelo id maior", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-08-15T12:00:00Z"));
    const semDatas = ap().create({ cycle: "sem datas (criada 15/08)" });
    const soDe = ap().create({ cycle: "só De 01/09", periodStart: "2026-09-01" });
    const soAte = ap().create({ cycle: "só Até 30/06", periodEnd: "2026-06-30" });
    const completa = ap().create({ cycle: "completa Até 10/10", periodStart: "2026-01-01", periodEnd: "2026-10-10" });
    const empate1 = ap().create({ cycle: "empate A", periodEnd: "2026-09-01" });
    const empate2 = ap().create({ cycle: "empate B", periodEnd: "2026-09-01" });
    // 10/10 · 01/09 (3 itens: empate2 > empate1 > soDe pelo id maior) · 15/08 · 30/06
    expect(
      ap()
        .list()
        .map((a) => a.id),
    ).toEqual([completa.id, empate2.id, empate1.id, soDe.id, semDatas.id, soAte.id]);
  });

  it("Critério 2 · Editar muda qualquer campo, mantém o id e persiste; limpar um campo vira null", () => {
    const a = ap().create({ cycle: "Ciclo", grade: "Dentro", summary: "antes" });
    const b = ap().update(a.id, {
      cycle: "Ciclo novo",
      periodStart: "2026-01-01",
      periodEnd: "2026-06-30",
      grade: "",
      strengths: "novo forte",
      improvements: "novo ponto",
      summary: "depois",
    });
    expect(b).toMatchObject({ id: a.id, cycle: "Ciclo novo", grade: null, strengths: "novo forte", summary: "depois" });
    expect(ap().list()[0]).toMatchObject({ id: a.id, cycle: "Ciclo novo", periodEnd: "2026-06-30", grade: null });
    expect(ap().update(99999, { cycle: "x" })).toBeNull();
    expect(Object.values(fieldsOf(() => ap().update(a.id, { cycle: " " })))).toContain("Escreva o ciclo da Avaliação.");
  });

  it("Critério 2 · Dois ciclos com o mesmo nome são permitidos no core (o aviso é só da tela)", () => {
    const a = ap().create({ cycle: "Avaliação 2026-S1" });
    const b = ap().create({ cycle: "avaliação 2026-s1" });
    const c = ap().create({ cycle: "Avaliação 2026-S1" });
    expect(new Set([a.id, b.id, c.id]).size).toBe(3);
    expect(ap().list()).toHaveLength(3);
  });

  it("Critério 3 · Apagar manda para a Lixeira (kind 'appraisal', título = ciclo) e tira da lista; duas vezes é false", () => {
    const a = ap().create({ cycle: "Para a Lixeira", periodEnd: "2026-06-30" });
    expect(ap().remove(a.id)).toBe(true);
    expect(ap().list()).toEqual([]);
    expect(inTrash(a.id)).toMatchObject({ kind: "appraisal", title: "Para a Lixeira" });
    expect(rawRow(a.id)?.deleted_at).toEqual(expect.any(String)); // marcou, não apagou
    expect(ap().remove(a.id)).toBe(false);
    expect(ap().update(a.id, { cycle: "Mudou na Lixeira" })).toBeNull();
    expect(rawRow(a.id)?.cycle).toBe("Para a Lixeira");
  });

  it("Critério 3 · Restaurar traz a Avaliação de volta, com os campos e no lugar da ordem; segunda vez é false", () => {
    const old = ap().create({ cycle: "Antiga", periodEnd: "2026-01-31", grade: "Dentro", strengths: "x" });
    const recent = ap().create({ cycle: "Recente", periodEnd: "2026-06-30" });
    ap().remove(old.id);
    expect(p.trash.restore("appraisal" as never, old.id)).toBe(true);
    expect(cycles()).toEqual(["Recente", "Antiga"]);
    expect(ap().list()[1]).toMatchObject({ id: old.id, grade: "Dentro", strengths: "x" });
    expect(inTrash(old.id)).toBeUndefined();
    expect(p.trash.restore("appraisal" as never, old.id)).toBe(false);
    expect(recent.id).toBeGreaterThan(0);
  });

  it("Regra · Purge de +31 dias apaga de vez só a Avaliação vencida e deixa as outras", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const t0 = new Date("2026-12-01T10:00:00Z");
    vi.setSystemTime(t0);
    const velha = ap().create({ cycle: "Velha" });
    const fica = ap().create({ cycle: "Fica ativa" });
    const nova = ap().create({ cycle: "Apagada depois" });
    ap().remove(velha.id);
    vi.setSystemTime(new Date(t0.getTime() + 60 * 60 * 1000));
    ap().remove(nova.id);
    expect(p.trash.purge(new Date(t0.getTime() + TRASH_RETENTION_DAYS * DAY + 1000))).toBe(1);
    expect(rawRow(velha.id)).toBeUndefined();
    expect(rawRow(nova.id)).toBeDefined();
    expect(rawRow(fica.id)).toBeDefined();
    expect(inTrash(nova.id)).toBeDefined();
  });

  it("Critério 4 · dashboard() sem Avaliação traz lastAppraisal null (e a chave existe)", () => {
    const d = p.dashboard(2026) as unknown as Record<string, unknown>;
    expect(Object.hasOwn(d, "lastAppraisal")).toBe(true);
    expect(d.lastAppraisal).toBeNull();
  });

  it("Critério 4 · lastAppraisal é o 1º da lista (ciclo e conceito, ou conceito null), sem filtro de ano", () => {
    ap().create({ cycle: "Velha", periodEnd: "2024-06-30", grade: "Abaixo" });
    expect(last(2026)).toMatchObject({ cycle: "Velha", grade: "Abaixo" });
    ap().create({ cycle: "Nova sem conceito", periodEnd: "2025-12-31" });
    expect(last(2026)).toMatchObject({ cycle: "Nova sem conceito", grade: null });
    expect(last(2020)).toMatchObject({ cycle: "Nova sem conceito" });
  });

  it("Critério 3 e 4 · Na Lixeira some do lastAppraisal (cai na anterior); restaurar volta; sem nenhuma, null", () => {
    const a = ap().create({ cycle: "Anterior", periodEnd: "2026-01-31", grade: "Dentro" });
    const b = ap().create({ cycle: "Última", periodEnd: "2026-06-30", grade: "Acima" });
    expect(last()).toMatchObject({ cycle: "Última", grade: "Acima" });
    ap().remove(b.id);
    expect(last()).toMatchObject({ cycle: "Anterior", grade: "Dentro" });
    p.trash.restore("appraisal" as never, b.id);
    expect(last()).toMatchObject({ cycle: "Última" });
    ap().remove(a.id);
    ap().remove(b.id);
    expect(last()).toBeNull();
  });

  it("Critério 6 · Avaliação não mexe nos contadores nem nos outros tipos (Entregas, Feedbacks, Cursos)", () => {
    p.deliveries.create({ date: "2026-05-01", title: "Entrega" });
    const before = JSON.stringify(p.dashboard(2026).counters);
    const a = ap().create({ cycle: "Qualquer" });
    expect(JSON.stringify(p.dashboard(2026).counters)).toBe(before);
    ap().remove(a.id);
    expect(p.deliveries.list()).toHaveLength(1);
  });
});
