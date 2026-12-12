// Ticket 601a · Testes de aceitação do Core de Competências (escritos ANTES do código; ticket de risco).
// Contrato em docs/specs/tests/601a.md: portfolio.competencies.{create,list,get,update,remove}, Lixeira com kind
// "competency" (título = nome), nome único sem diferenciar maiúsculas entre as ativas, ligações que a Lixeira não toca.
// As ligações (delivery_competency etc.) são gravadas por SQL direto: as gavetas só ligam no 601b.
// Dados só numa pasta temporária (vitest.config.ts aponta o tmpdir para .tmp/).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isConflictError, isValidationError, openPortfolio, type Portfolio, TRASH_RETENTION_DAYS } from "./index.ts";

const DAY = 24 * 60 * 60 * 1000;
const DUPLICATE = "Já existe uma Competência com esse nome.";
const RESTORE_CLASH = "Já existe uma Competência com esse nome. Renomeie uma delas antes de restaurar.";
const LEVEL = "O nível vai de 1 a 5.";

type Competency = {
  id: number;
  name: string;
  type: "technical" | "behavioral";
  currentLevel: number | null;
  targetLevel: number | null;
  createdAt: string;
  updatedAt: string;
};
type Evidence = { kind: "delivery" | "feedback" | "course"; id: number; title: string; date: string };
type Detail = Competency & {
  evidences: Evidence[];
  actions: { id: number; title: string; term: string; status: string; dueDate: string | null }[];
};
type Competencies = {
  create(input: unknown): Competency;
  list(): Competency[];
  get(id: number): Detail | null;
  update(id: number, input: unknown): Competency | null;
  remove(id: number): boolean;
};

let dataDir: string;
let p: Portfolio;
const co = () => (p as unknown as { competencies: Competencies }).competencies;
const python = () => co().create({ name: "Python", type: "technical", currentLevel: 3, targetLevel: 4 });

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-601a-core-"));
  p = openPortfolio({ dataDir });
});
afterEach(() => {
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

function raw<T>(fn: (db: Database.Database) => T): T {
  const db = new Database(join(dataDir, "portfolio.db"));
  db.pragma("foreign_keys = ON");
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const link = (table: string, ownerCol: string, ownerId: number, competencyId: number) =>
  raw((db) => db.prepare(`INSERT INTO ${table} (${ownerCol}, competency_id) VALUES (?, ?)`).run(ownerId, competencyId));
const linkCount = (table: string, ownerCol: string, ownerId: number) =>
  raw((db) => (db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${ownerCol} = ?`).get(ownerId) as { n: number }).n);
function fieldsOf(fn: () => unknown): Record<string, string> {
  try {
    fn();
  } catch (error) {
    if (isValidationError(error)) return error.fields;
    throw error;
  }
  throw new Error("esperava ValidationError");
}
const messages = (fn: () => unknown) => Object.values(fieldsOf(fn));
const inTrash = (id: number) => p.trash.list().find((i) => (i.kind as string) === "competency" && i.id === id);

describe("601a · Core · Competências (critérios 1, 6 e 9)", () => {
  it("Critério 1 · Cria 'Python' (técnica, atual 3, desejado 4): os campos voltam e ela entra na lista", () => {
    const c = python();
    expect(c).toMatchObject({ name: "Python", type: "technical", currentLevel: 3, targetLevel: 4 });
    expect(c.id).toBeGreaterThan(0);
    expect(
      co()
        .list()
        .map((x) => x.id),
    ).toEqual([c.id]);
  });

  it("Critério 1 · Níveis são opcionais (vêm null) e o nome é aparado", () => {
    const c = co().create({ name: "  Comunicação  ", type: "behavioral" });
    expect(c).toMatchObject({ name: "Comunicação", type: "behavioral", currentLevel: null, targetLevel: null });
  });

  it("Critério 1 · Nome e tipo são obrigatórios, com aviso em português", () => {
    expect(fieldsOf(() => co().create({ type: "technical" })).name).toBe("Escreva o nome da Competência.");
    expect(fieldsOf(() => co().create({ name: "   ", type: "technical" })).name).toBe("Escreva o nome da Competência.");
    expect(fieldsOf(() => co().create({ name: "Go" }))).toHaveProperty("type");
    expect(fieldsOf(() => co().create({ name: "Go", type: "outra" }))).toHaveProperty("type");
    expect(co().list()).toEqual([]);
  });

  it("Critério 9 · Nível 0, 6 e 2,5 (atual ou desejado) dão 'O nível vai de 1 a 5.' e nada é gravado", () => {
    for (const level of [0, 6, 2.5, -1]) {
      expect(messages(() => co().create({ name: "X", type: "technical", currentLevel: level }))).toContain(LEVEL);
      expect(messages(() => co().create({ name: "X", type: "technical", targetLevel: level }))).toContain(LEVEL);
    }
    const c = python();
    expect(messages(() => co().update(c.id, { name: "Python", type: "technical", currentLevel: 6 }))).toContain(LEVEL);
    expect(co().get(c.id)).toMatchObject({ currentLevel: 3 });
    expect(co().list()).toHaveLength(1);
    // Os limites valem.
    expect(co().create({ name: "Min", type: "technical", currentLevel: 1, targetLevel: 5 })).toMatchObject({
      currentLevel: 1,
      targetLevel: 5,
    });
  });

  it("Regra · Lista em ordem alfabética sem diferenciar maiúsculas", () => {
    for (const name of ["python", "Comunicação", "Go", "ágil"]) co().create({ name, type: "technical" });
    expect(
      co()
        .list()
        .map((x) => x.name),
    ).toEqual(["ágil", "Comunicação", "Go", "python"]);
  });
});

describe("601a · Core · Nome único entre as ativas (ADR 0008)", () => {
  it("'Python', 'python' e ' PYTHON ' são o mesmo nome: a duplicada dá ValidationError em fields.name", () => {
    python();
    for (const dup of ["python", " PYTHON ", "Python"]) {
      expect(fieldsOf(() => co().create({ name: dup, type: "behavioral" })).name).toBe(DUPLICATE);
    }
    expect(co().list()).toHaveLength(1);
  });

  it("'Ética' e 'ÉTICA' colidem, inclusive com o acento decomposto (NFC); sem acento é outro nome", () => {
    co().create({ name: "Ética", type: "behavioral" });
    expect(fieldsOf(() => co().create({ name: "ÉTICA", type: "behavioral" })).name).toBe(DUPLICATE);
    expect(fieldsOf(() => co().create({ name: "Ética", type: "behavioral" })).name).toBe(DUPLICATE);
    co().create({ name: "Comunicação", type: "behavioral" });
    expect(co().create({ name: "Comunicacao", type: "behavioral" }).id).toBeGreaterThan(0); // acento conta
  });

  it("Editar: trocar só a caixa do próprio nome vale; trocar para o nome de outra dá o aviso", () => {
    const a = python();
    const b = co().create({ name: "Go", type: "technical" });
    expect(co().update(a.id, { name: "PYTHON", type: "technical" })).toMatchObject({ name: "PYTHON" });
    expect(fieldsOf(() => co().update(b.id, { name: "python", type: "technical" })).name).toBe(DUPLICATE);
    expect(co().get(b.id)?.name).toBe("Go");
  });

  it("Editar nome, tipo e níveis mantém o id e as ligações; item inexistente devolve null", () => {
    const c = python();
    const d = p.deliveries.create({ date: "2026-12-01", title: "Entrega A" });
    link("delivery_competency", "delivery_id", d.id, c.id);
    const edited = co().update(c.id, { name: "Python 3", type: "behavioral", currentLevel: null, targetLevel: 5 });
    expect(edited).toMatchObject({
      id: c.id,
      name: "Python 3",
      type: "behavioral",
      currentLevel: null,
      targetLevel: 5,
    });
    expect(
      co()
        .get(c.id)
        ?.evidences.map((e) => e.id),
    ).toEqual([d.id]);
    expect(co().update(9999, { name: "Nada", type: "technical" })).toBeNull();
  });

  it("A restrição vale no banco só para as ativas: nome de Competência na Lixeira pode ser usado de novo", () => {
    const old = python();
    expect(co().remove(old.id)).toBe(true);
    const again = co().create({ name: "python", type: "technical" });
    expect(again.id).not.toBe(old.id);
  });
});

describe("601a · Core · Lixeira (critério 6, ADR 0002)", () => {
  it("Apagar manda para a Lixeira com kind 'competency' e título = nome; sai da lista; apagar de novo é false", () => {
    const c = python();
    expect(co().remove(c.id)).toBe(true);
    expect(co().list()).toEqual([]);
    expect(co().get(c.id)).toBeNull();
    expect(inTrash(c.id)).toMatchObject({ title: "Python" });
    expect(co().remove(c.id)).toBe(false);
    expect(co().update(c.id, { name: "Python", type: "technical" })).toBeNull(); // na Lixeira só leitura
    expect(co().remove(9999)).toBe(false);
  });

  it("Restaurar traz a Competência de volta igual", () => {
    const c = python();
    co().remove(c.id);
    expect(p.trash.restore("competency", c.id)).toBe(true);
    expect(co().list()).toMatchObject([{ id: c.id, name: "Python", currentLevel: 3, targetLevel: 4 }]);
    expect(inTrash(c.id)).toBeUndefined();
  });

  it("Restaurar com o nome já usado por outra ativa lança ConflictError em português e deixa na Lixeira", () => {
    const old = python();
    co().remove(old.id);
    co().create({ name: "PYTHON", type: "technical" });
    let caught: unknown;
    try {
      p.trash.restore("competency", old.id);
    } catch (error) {
      caught = error;
    }
    expect(isConflictError(caught)).toBe(true);
    expect((caught as Error).message).toBe(RESTORE_CLASH);
    expect(inTrash(old.id)).toBeDefined();
    expect(co().list()).toHaveLength(1);
  });
});

describe("601a · Core · Evidências por ligação (critérios 6 e 7; ligação por SQL, as gavetas vêm no 601b)", () => {
  /** Python ligada a Entrega (2026-12-07), Feedback (2026-11-20), Curso concluído (2026-12-01) e Curso em andamento. */
  function seed() {
    const c = python();
    const delivery = p.deliveries.create({ date: "2026-12-07", title: "Entrega com Python" });
    const feedback = p.feedbacks.create({ date: "2026-11-20", said: "Código limpo" });
    const done = p.courses.create({ name: "Curso concluído", status: "completed", completedOn: "2026-12-01" });
    const going = p.courses.create({ name: "Curso em andamento", status: "in_progress" });
    raw((db) => db.prepare("UPDATE course SET created_at = ? WHERE id = ?").run("2026-10-05T12:00:00.000Z", going.id));
    link("delivery_competency", "delivery_id", delivery.id, c.id);
    link("feedback_competency", "feedback_id", feedback.id, c.id);
    link("course_competency", "course_id", done.id, c.id);
    link("course_competency", "course_id", going.id, c.id);
    return { c, delivery, feedback, done, going };
  }

  it("Lista Entregas, Feedbacks e Cursos que citam a Competência, do mais recente para o mais antigo", () => {
    const { c, delivery, feedback, done, going } = seed();
    expect(co().get(c.id)?.evidences).toEqual([
      { kind: "delivery", id: delivery.id, title: "Entrega com Python", date: "2026-12-07" },
      { kind: "course", id: done.id, title: "Curso concluído", date: "2026-12-01" },
      { kind: "feedback", id: feedback.id, title: "Código limpo", date: "2026-11-20" },
      { kind: "course", id: going.id, title: "Curso em andamento", date: "2026-10-05" }, // em andamento: data do registro
    ]);
  });

  it("Sem ligações, a lista de evidências vem vazia", () => {
    expect(co().get(python().id)?.evidences).toEqual([]);
  });

  it("Critério 7 · Evidência na Lixeira não aparece e volta ao restaurar", () => {
    const { c, delivery, feedback, done } = seed();
    p.deliveries.remove(delivery.id);
    p.feedbacks.remove(feedback.id);
    p.courses.remove(done.id);
    expect(
      co()
        .get(c.id)
        ?.evidences.map((e) => e.title),
    ).toEqual(["Curso em andamento"]);
    p.trash.restore("delivery", delivery.id);
    expect(
      co()
        .get(c.id)
        ?.evidences.map((e) => e.id),
    ).toContain(delivery.id);
  });

  it("Critério 6 · Apagar a Competência não toca nas ligações; restaurar traz as evidências iguais", () => {
    const { c, delivery } = seed();
    const before = co().get(c.id)?.evidences;
    co().remove(c.id);
    expect(linkCount("delivery_competency", "delivery_id", delivery.id)).toBe(1); // a Lixeira não apaga ligação
    expect(co().get(c.id)).toBeNull();
    p.trash.restore("competency", c.id);
    expect(co().get(c.id)?.evidences).toEqual(before);
  });

  it("Ações do PDI ligadas aparecem à parte das evidências, só as ativas", () => {
    const c = python();
    const goal = p.pdi.goals.create({ term: "short", text: "Falar melhor" });
    const a = p.pdi.actions.create({ goalId: goal.id, title: "Ação ligada", dueDate: "2027-01-30" });
    const gone = p.pdi.actions.create({ goalId: goal.id, title: "Ação apagada", dueDate: "2027-02-01" });
    link("pdi_action_competency", "pdi_action_id", a.id, c.id);
    link("pdi_action_competency", "pdi_action_id", gone.id, c.id);
    p.pdi.actions.remove(gone.id);
    const detail = co().get(c.id);
    expect(detail?.actions.map((x) => x.title)).toEqual(["Ação ligada"]);
    expect(detail?.evidences).toEqual([]);
  });

  it("Purge (+31 dias) apaga as ligações do item purgado e mantém as outras", () => {
    const { c, delivery, feedback } = seed();
    p.deliveries.remove(delivery.id);
    expect(p.trash.purge(new Date(Date.now() + (TRASH_RETENTION_DAYS + 1) * DAY))).toBeGreaterThan(0);
    expect(linkCount("delivery_competency", "delivery_id", delivery.id)).toBe(0);
    expect(linkCount("feedback_competency", "feedback_id", feedback.id)).toBe(1);
    expect(co().get(c.id)?.evidences.length).toBe(3);
  });

  it("Purge da Competência apaga as suas ligações nas 4 tabelas, sem tocar nos itens", () => {
    const { c, delivery } = seed();
    co().remove(c.id);
    p.trash.purge(new Date(Date.now() + (TRASH_RETENTION_DAYS + 1) * DAY));
    for (const table of ["delivery_competency", "feedback_competency", "course_competency"]) {
      expect(
        raw((db) => (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n),
        table,
      ).toBe(0);
    }
    expect(p.deliveries.list().map((d) => d.id)).toEqual([delivery.id]);
  });
});
