// Ticket 802 · Critérios 1 a 4 e regra 6 no core: Cursos concluídos e Ações feitas no período, lidos por prepare() (801).
// Escrito ANTES do código (momento 1). Contrato em docs/specs/tests/802.md: prepare({ from, to }) devolve
// courses (id, name, institution, completedOn) e actions (id, title, goalText, term, doneOn), da mais recente
// para a mais antiga, mais counts.courses, counts.actions, coursesWithoutDate e actionsWithoutDate.
// Dados só em .tmp/ (vitest.config.ts), nunca no sistema real.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "./db.ts";
import { openPortfolio, type Portfolio } from "./index.ts";

// Momento 1 (802): o código ainda não existe; este arquivo falha pelo motivo certo. O FullStack tira estas 3 linhas ao entregar o código.
if (!("prepare" in openPortfolio({ dataDir: join(mkdtempSync(join(tmpdir(), "portfolio-802-probe-")), "data") })))
  expect.fail("802: teste escrito antes do código (momento 1), ainda sem a coluna done_on / a leitura do período");

let root: string;
let p: Portfolio;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-802-prepare-"));
  p = openPortfolio({ dataDir: join(root, "data"), migration: "apply" });
});
afterEach(() => {
  p.close();
  rmSync(root, { recursive: true, force: true });
});

/** Lê prepare() sem depender do tipo novo (o tsc fica verde antes do código). */
type Step = {
  courses?: Array<{ id: number; name: string; institution: string | null; completedOn?: string | null }>;
  actions?: Array<{
    id: number;
    title: string;
    goalText?: string | null;
    term?: string;
    doneOn?: string | null;
  }>;
  counts?: { courses?: number; actions?: number };
  coursesWithoutDate?: number;
  actionsWithoutDate?: number;
};
const prepare = (query: { from: string; to: string }) =>
  (p as unknown as { prepare(q: { from: string; to: string }): Step }).prepare(query);

const addCourse = (input: Record<string, unknown>) => p.courses.create(input).id;
const addGoal = (term: string, text: string) => p.pdi.goals.create({ term, text }).id;
const addAction = (goalId: number, title: string) => p.pdi.actions.create({ goalId, title, dueDate: "2027-01-31" });
/** Ajuste cru no banco, só para montar os casos que o core não cria (volta à versão antiga, Ação antiga sem data). */
const raw = (sql: string, ...args: unknown[]) => {
  const db = openDatabase(join(root, "data"));
  try {
    db.prepare(sql).run(...args);
  } finally {
    db.close();
  }
};
const setDoneOn = (id: number, day: string) =>
  raw("UPDATE pdi_action SET done_on = ?, status = 'done' WHERE id = ?", day, id);
const rowsOf = (sql: string) => {
  const db = openDatabase(join(root, "data"));
  try {
    return db.prepare(sql).all();
  } finally {
    db.close();
  }
};

const RANGE = { from: "2026-10-01", to: "2026-12-15" };

describe("802 · Critério 1 e 3: Cursos concluídos no período", () => {
  it("Curso concluído dentro do período entra com nome, plataforma e data; os de fora e os não concluídos não", () => {
    addCourse({ name: "Kubernetes básico", institution: "Alura", status: "completed", completedOn: "2026-11-10" });
    addCourse({ name: "Oratória", status: "completed", completedOn: "2026-12-15" }); // última ponta, inclusiva
    addCourse({ name: "Excel avançado", institution: "Udemy", status: "completed", completedOn: "2026-09-30" }); // antes
    addCourse({ name: "Inglês", institution: "Cultura", status: "completed", completedOn: "2026-12-16" }); // depois
    addCourse({ name: "Em andamento", status: "in_progress", completedOn: "2026-11-20" });
    const r = prepare(RANGE);
    expect(r.courses).toEqual([
      { id: 2, name: "Oratória", institution: null, completedOn: "2026-12-15" },
      { id: 1, name: "Kubernetes básico", institution: "Alura", completedOn: "2026-11-10" },
    ]);
  });

  it("Curso concluído sem data não entra e é contado em coursesWithoutDate; o mesmo no período padrão", () => {
    addCourse({ name: "Kubernetes básico", institution: "Alura", status: "completed", completedOn: "2026-11-10" });
    addCourse({ name: "Excel avançado", status: "completed" });
    addCourse({ name: "Arquitetura", status: "completed" });
    addCourse({ name: "Em andamento", status: "in_progress" });
    const r = prepare(RANGE);
    expect(r.courses?.map((c) => c.id)).toEqual([1]);
    expect(r.coursesWithoutDate).toBe(2);
    expect(r.counts?.courses).toBe(1);
  });

  it("Curso na Lixeira não aparece nem conta como sem data", () => {
    addCourse({ name: "Na Lixeira", status: "completed", completedOn: "2026-11-01" });
    addCourse({ name: "Sem data na Lixeira", status: "completed" });
    p.courses.remove(1);
    p.courses.remove(2);
    const r = prepare(RANGE);
    expect(r.courses).toEqual([]);
    expect(r.counts?.courses).toBe(0);
    expect(r.coursesWithoutDate).toBe(0);
  });

  it("Critério 3 · Grupo vazio: lista vazia e contagem 0", () => {
    const r = prepare(RANGE);
    expect(r.courses).toEqual([]);
    expect(r.actions).toEqual([]);
    expect(r.counts).toMatchObject({ courses: 0, actions: 0 });
  });

  it("Curso fora do período não desaparece: concluído com data fora não é 'sem data'; sem data é contado em todo período", () => {
    addCourse({ name: "Antigo", status: "completed", completedOn: "2026-01-10" });
    addCourse({ name: "Sem data", status: "completed" });
    const r = prepare(RANGE);
    expect(r.courses).toEqual([]);
    expect(r.coursesWithoutDate).toBe(1);
  });
});

describe("802 · Critério 2, 3 e 4: Ações feitas no período", () => {
  it("Ação feita dentro do período entra com Ação, Objetivo, bloco e doneOn; a não feita não", () => {
    const g = addGoal("short", "Liderar um projeto");
    const a = addAction(g, "Fazer o curso de oratória");
    const b = addAction(g, "Apresentar a retro do time");
    const c = addAction(g, "Ainda por fazer");
    setDoneOn(a.id, "2026-11-20");
    setDoneOn(b.id, "2026-12-15");
    expect(c.id).toBeGreaterThan(0);
    const r = prepare(RANGE);
    expect(r.actions).toEqual([
      {
        id: b.id,
        title: "Apresentar a retro do time",
        goalText: "Liderar um projeto",
        term: "short",
        doneOn: "2026-12-15",
      },
      {
        id: a.id,
        title: "Fazer o curso de oratória",
        goalText: "Liderar um projeto",
        term: "short",
        doneOn: "2026-11-20",
      },
    ]);
    expect(r.counts?.actions).toBe(2);
  });

  it("Mostra os 3 blocos: Curto, Médio e Longo prazo", () => {
    const terms: [string, string][] = [
      ["short", "Curto"],
      ["medium", "Médio"],
      ["long", "Longo"],
    ];
    for (const [term, label] of terms) {
      const g = addGoal(term, `Objetivo ${label}`);
      const a = addAction(g, `Ação ${label}`);
      setDoneOn(a.id, "2026-11-01");
      const found = (prepare(RANGE).actions ?? []).find((x) => x.id === a.id);
      expect(found?.term).toBe(term);
    }
  });

  it("A feita antes e depois do período fica de fora; só a de dentro entra", () => {
    const g = addGoal("short", "G");
    const before = addAction(g, "Antes");
    const edge = addAction(g, "Na primeira ponta");
    const after = addAction(g, "Depois");
    setDoneOn(before.id, "2026-09-30");
    setDoneOn(edge.id, "2026-10-01");
    setDoneOn(after.id, "2026-12-16");
    expect(prepare(RANGE).actions?.map((a) => a.id)).toEqual([edge.id]);
  });

  it("Regra 2 · Ação feita sem data (de antes da atualização) não entra e é contada em actionsWithoutDate", () => {
    const g = addGoal("short", "G");
    const old = addAction(g, "Feita antes da atualização");
    const dated = addAction(g, "Feita depois");
    raw("UPDATE pdi_action SET status = 'done', done_on = NULL WHERE id = ?", old.id);
    setDoneOn(dated.id, "2026-11-10");
    const r = prepare(RANGE);
    expect(r.actions?.map((a) => a.id)).toEqual([dated.id]);
    expect(r.actionsWithoutDate).toBe(1);
    expect(r.counts).toEqual({ courses: 0, actions: 1, deliveries: 0, praises: 0, improvements: 0 });
  });

  it("Regra 6 · Volta à versão antiga: status todo com done_on preenchido não entra (exige done)", () => {
    const g = addGoal("short", "G");
    const a = addAction(g, "Voltou a fazer");
    setDoneOn(a.id, "2026-11-10");
    raw("UPDATE pdi_action SET status = 'todo' WHERE id = ?", a.id);
    const r = prepare(RANGE);
    expect(r.actions).toEqual([]);
    expect(r.counts?.actions).toBe(0);
  });

  it("Ação na Lixeira e Ação com o Objetivo na Lixeira não aparecem nem contam", () => {
    const g1 = addGoal("short", "G1");
    const g2 = addGoal("medium", "G2");
    const a1 = addAction(g1, "Na Lixeira");
    const a2 = addAction(g2, "Objetivo na Lixeira");
    setDoneOn(a1.id, "2026-11-10");
    setDoneOn(a2.id, "2026-11-10");
    p.pdi.actions.remove(a1.id);
    p.pdi.goals.remove(g2);
    const r = prepare(RANGE);
    expect(r.actions).toEqual([]);
    expect(r.actionsWithoutDate).toBe(0);
  });

  it("Critério 4 · Ler o período não grava nada: banco e cópias iguais antes e depois", () => {
    const g = addGoal("short", "G");
    const a = addAction(g, "Feita");
    setDoneOn(a.id, "2026-11-10");
    addCourse({ name: "K", status: "completed", completedOn: "2026-11-10" });
    const snapshot = () => ({
      action: rowsOf("SELECT * FROM pdi_action ORDER BY id"),
      course: rowsOf("SELECT * FROM course ORDER BY id"),
      trash: p.trash.list(),
    });
    const before = snapshot();
    prepare(RANGE);
    prepare({ from: "2025-01-01", to: "2027-01-01" });
    expect(snapshot()).toEqual(before);
  });
});

describe("802 · Filtros continuam valendo: período inválido não vira leitura", () => {
  it("to antes de from lança ValidationError (não devolve lista nenhuma)", () => {
    expect(() => prepare({ from: "2026-12-10", to: "2026-12-01" })).toThrow();
  });
});
