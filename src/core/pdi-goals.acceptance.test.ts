// Ticket 302 · Testes de aceitação na costura do Core: vários Objetivos por prazo, Ação ligada a 1 Objetivo,
// contas por Objetivo e por prazo, Lixeira do Objetivo (leva e traz as Ações certas), purge e mover Ação.
// Contrato em docs/specs/tests/302.md. Banco novo numa pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidationError, openPortfolio, type Portfolio } from "./index.ts";

const TODAY = "2026-12-10";
const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-12-10T12:00:00.000Z");
type Term = "short" | "medium" | "long";

type Action = { id: number; goalId: number; term: Term; title: string; status: string };
type Goal = { id: number; term: Term; text: string };
type GoalView = Goal & { progress: number | null; done?: number; total?: number; actions: Action[] };
type BlockView = { term: Term; progress: number | null; done?: number; total?: number; goals: GoalView[] };

// O core novo ganha pdi.goals e muda o formato de get(); o tipo de hoje não os conhece.
type Api = {
  get(o?: { today?: string }): { blocks: BlockView[] };
  goals: {
    create(input: unknown): Goal;
    update(id: number, input: unknown): Goal | null;
    remove(id: number): boolean;
  };
  actions: {
    create(input: unknown): Action;
    update(id: number, input: unknown): Action | null;
    remove(id: number): boolean;
  };
};

let dataDir: string;
let p: Portfolio;
let pdi: Api;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-302-core-"));
  p = openPortfolio({ dataDir });
  pdi = p.pdi as unknown as Api;
});

afterEach(() => {
  vi.useRealTimers();
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const goal = (term: Term, text: string) => pdi.goals.create({ term, text });
const action = (g: Goal, title: string, dueDate = "2027-01-15") => pdi.actions.create({ goalId: g.id, title, dueDate });
const done = (a: Action) => pdi.actions.update(a.id, { status: "done" });

const block = (term: Term) => {
  const found = pdi.get({ today: TODAY }).blocks.find((b) => b.term === term);
  if (!found) throw new Error(`prazo ${term} não veio`);
  return found;
};
const goalView = (g: Goal) => block(g.term).goals.find((x) => x.id === g.id);

function validationFields(fn: () => unknown): Record<string, string> | undefined {
  try {
    fn();
  } catch (error) {
    if (isValidationError(error)) return error.fields;
    throw error;
  }
  return undefined;
}

function raw<T>(sql: string, ...args: unknown[]): T {
  const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
  try {
    return db.prepare(sql).all(...args) as T;
  } finally {
    db.close();
  }
}

const trashIds = (kind: string) =>
  p.trash
    .list()
    .filter((i) => (i.kind as string) === kind)
    .map((i) => i.id);

describe("302 · Objetivos e contas", () => {
  it("Critérios 2 e 4 · Dois Objetivos no mesmo prazo: cada um tem a sua barra e a do prazo soma todas as Ações", () => {
    const g1 = goal("short", "Melhorar a comunicação");
    const g2 = goal("short", "Aprender arquitetura");
    const a = [action(g1, "Ler livro"), action(g1, "Apresentar resumo"), action(g2, "Curso"), action(g2, "Sistema")];
    done(a[0] as Action);
    done(a[2] as Action);
    done(a[3] as Action);

    expect(block("short").goals.map((g) => g.text)).toEqual(["Melhorar a comunicação", "Aprender arquitetura"]);
    expect(goalView(g1)).toMatchObject({ progress: 0.5, done: 1, total: 2 });
    expect(goalView(g2)).toMatchObject({ progress: 1, done: 2, total: 2 });
    expect(block("short")).toMatchObject({ progress: 0.75, done: 3, total: 4 });
    expect(goalView(g1)?.actions.every((x) => x.goalId === g1.id && x.term === "short")).toBe(true);
  });

  it("Regra 7 · Objetivo sem Ações: progress null e sem done/total; prazo sem Ações também", () => {
    const g = goal("long", "Chegar a Staff");
    expect(goalView(g)?.progress).toBeNull();
    expect(goalView(g)).not.toHaveProperty("total");
    expect(block("long").progress).toBeNull();
    expect(block("medium").goals).toEqual([]);
  });

  it("Critério 5 · Objetivo vazio, só espaços ou com 501 caracteres é recusado em português e nada é gravado", () => {
    for (const text of ["", "   ", "a".repeat(501), undefined]) {
      const fields = validationFields(() => goal("short", text as string));
      expect(fields?.text, JSON.stringify(text)).toMatch(/[ãçéíóúê]|Objetivo|objetivo/);
    }
    expect(block("short").goals).toEqual([]);
    expect(goal("short", `  ${"b".repeat(500)}  `).text).toBe("b".repeat(500));
  });

  it("Critério 5 · Editar troca só o texto, com a mesma regra; o prazo do Objetivo nunca muda", () => {
    const g = goal("medium", "Chegar a Pleno");
    expect(pdi.goals.update(g.id, { text: "Chegar a Pleno em 2027", term: "long" })).toMatchObject({
      id: g.id,
      term: "medium",
      text: "Chegar a Pleno em 2027",
    });
    expect(validationFields(() => pdi.goals.update(g.id, { text: "" }))?.text).toBeTruthy();
    expect(validationFields(() => pdi.goals.update(g.id, { text: "x".repeat(501) }))?.text).toBeTruthy();
    expect(goalView(g)?.text).toBe("Chegar a Pleno em 2027");
    expect(pdi.goals.update(999_999, { text: "Nada" })).toBeNull();
  });

  it("Critério 3 · Ação sem goalId, com Objetivo inexistente ou apagado é recusada com 'Escolha o Objetivo da Ação.'", () => {
    const g = goal("short", "Objetivo que vai para a Lixeira");
    const other = goal("short", "Fica");
    expect(pdi.goals.remove(g.id)).toBe(true);
    for (const goalId of [undefined, null, "1", 0, 999_999, g.id]) {
      expect(
        validationFields(() => pdi.actions.create({ goalId, title: "Ler", dueDate: "2027-01-15" }))?.goalId,
        String(goalId),
      ).toBe("Escolha o Objetivo da Ação.");
    }
    expect(raw<unknown[]>("SELECT id FROM pdi_action")).toEqual([]);
    expect(action(other, "Ler")).toMatchObject({ goalId: other.id, term: "short", status: "todo" });
  });

  it("Regra 3 · O prazo da Ação vem do Objetivo, mesmo se vier outro term na entrada", () => {
    const g = goal("long", "Chegar a Staff");
    const a = pdi.actions.create({ goalId: g.id, term: "short", title: "Mentorar", dueDate: "2028-01-01" });
    expect(a.term).toBe("long");
    expect(raw<{ term: string }[]>("SELECT term FROM pdi_action WHERE id = ?", a.id)).toEqual([{ term: "long" }]);
  });
});

describe("302 · Mover Ação entre Objetivos (regra 3, critério 9)", () => {
  it("Mover para Objetivo do mesmo prazo: a Ação muda de lugar e as duas barras se ajustam", () => {
    const g1 = goal("short", "Um");
    const g2 = goal("short", "Dois");
    const a = action(g1, "Mover-me");
    done(a);
    expect(pdi.actions.update(a.id, { goalId: g2.id })).toMatchObject({ goalId: g2.id, term: "short" });
    expect(goalView(g1)?.actions).toEqual([]);
    expect(goalView(g1)?.progress).toBeNull();
    expect(goalView(g2)).toMatchObject({ progress: 1, done: 1, total: 1 });
  });

  it("Objetivo de outro prazo dá erro em português em goalId e nada muda", () => {
    const g1 = goal("short", "Curto");
    const g2 = goal("medium", "Médio");
    const a = action(g1, "Fico no curto");
    const fields = validationFields(() => pdi.actions.update(a.id, { goalId: g2.id }));
    expect(fields?.goalId).toMatch(/prazo/i);
    expect(goalView(g1)?.actions.map((x) => x.id)).toEqual([a.id]);
    expect(raw<{ term: string; goal_id: number }[]>("SELECT term, goal_id FROM pdi_action")).toEqual([
      { term: "short", goal_id: g1.id },
    ]);
  });

  it("Objetivo apagado ou inexistente como destino é recusado", () => {
    const g1 = goal("short", "Curto");
    const gone = goal("short", "Apagado");
    pdi.goals.remove(gone.id);
    const a = action(g1, "Fico");
    for (const goalId of [gone.id, 999_999]) {
      expect(validationFields(() => pdi.actions.update(a.id, { goalId }))?.goalId).toBe("Escolha o Objetivo da Ação.");
    }
  });
});

describe("302 · Lixeira do Objetivo (regras 5 e 6, critério 6)", () => {
  it("Apagar Objetivo com 2 Ações ativas e 1 já na Lixeira; restaurar volta só as 2", () => {
    const g = goal("short", "Vai e volta");
    const keep = goal("short", "Fica");
    const a1 = action(g, "Ativa 1");
    const a2 = action(g, "Ativa 2");
    const before = action(g, "Apagada antes");
    const other = action(keep, "De outro Objetivo");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T0);
    expect(pdi.actions.remove(before.id)).toBe(true);
    vi.setSystemTime(new Date(T0.getTime() + 60_000));
    expect(pdi.goals.remove(g.id)).toBe(true);

    expect(block("short").goals.map((x) => x.id)).toEqual([keep.id]);
    expect(block("short")).toMatchObject({ done: 0, total: 1 });
    const stamps = raw<{ id: number; deleted_at: string | null }[]>(
      "SELECT id, deleted_at FROM pdi_action ORDER BY id",
    );
    const goalStamp = raw<{ deleted_at: string }[]>("SELECT deleted_at FROM pdi_goal WHERE id = ?", g.id)[0]
      ?.deleted_at;
    expect(stamps.find((s) => s.id === a1.id)?.deleted_at).toBe(goalStamp);
    expect(stamps.find((s) => s.id === a2.id)?.deleted_at).toBe(goalStamp);
    expect(stamps.find((s) => s.id === before.id)?.deleted_at).not.toBe(goalStamp);
    expect(stamps.find((s) => s.id === other.id)?.deleted_at).toBeNull();

    // Na Lixeira: o Objetivo com o rótulo do prazo; as levadas junto não aparecem soltas; a apagada antes aparece.
    const item = p.trash.list().find((i) => (i.kind as string) === "pdi_goal");
    expect(item).toMatchObject({ id: g.id, title: "Vai e volta", term: "short" });
    expect(trashIds("pdi_action")).toEqual([before.id]);

    expect(p.trash.restore("pdi_goal", g.id)).toBe(true);
    expect(
      goalView(g)
        ?.actions.map((x) => x.id)
        .sort(),
    ).toEqual([a1.id, a2.id].sort());
    expect(trashIds("pdi_action")).toEqual([before.id]);
    expect(trashIds("pdi_goal")).toEqual([]);
  });

  it("Restaurar uma Ação levada junto com o Objetivo é recusado e ela continua na Lixeira", () => {
    const g = goal("medium", "Objetivo apagado");
    const a = action(g, "Levada junto");
    pdi.goals.remove(g.id);
    let result: unknown;
    try {
      result = p.trash.restore("pdi_action", a.id);
    } catch (error) {
      result = error;
      expect(String((error as Error).message)).toBe("Restaure primeiro o Objetivo desta Ação.");
    }
    expect(result).not.toBe(true);
    expect(raw<{ n: number }[]>("SELECT count(*) AS n FROM pdi_action WHERE deleted_at IS NULL")).toEqual([{ n: 0 }]);
    expect(raw<unknown[]>("PRAGMA foreign_key_check")).toEqual([]);
  });

  it("Purge com relógio falso: 30 dias e 1 s leva o Objetivo e as Ações; 29 dias e 23 h fica", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T0);
    const old = goal("short", "Velho");
    const oldActions = [action(old, "V1"), action(old, "V2")];
    const fresh = goal("long", "Novo");
    action(fresh, "N1");
    pdi.goals.remove(old.id);
    vi.setSystemTime(new Date(T0.getTime() + 60 * 60 * 1000));
    pdi.goals.remove(fresh.id);

    expect(p.trash.purge(new Date(T0.getTime() + 29 * DAY + 23 * 60 * 60 * 1000))).toBe(0);
    expect(raw<unknown[]>("SELECT id FROM pdi_goal")).toHaveLength(2);

    p.trash.purge(new Date(T0.getTime() + 30 * DAY + 1000));
    expect(raw<{ id: number }[]>("SELECT id FROM pdi_goal")).toEqual([{ id: fresh.id }]);
    const left = raw<{ id: number }[]>("SELECT id FROM pdi_action").map((r) => r.id);
    for (const a of oldActions) expect(left).not.toContain(a.id);
    expect(left).toHaveLength(1);
    expect(raw<unknown[]>("PRAGMA foreign_key_check")).toEqual([]);
    expect(
      raw<unknown[]>(
        `SELECT a.id FROM pdi_action a JOIN pdi_goal g ON g.id = a.goal_id
         WHERE a.deleted_at IS NULL AND g.deleted_at IS NOT NULL`,
      ),
    ).toEqual([]);
  });

  it("Apagar ou editar Objetivo já na Lixeira ou inexistente: false e null", () => {
    const g = goal("short", "Uma vez");
    expect(pdi.goals.remove(g.id)).toBe(true);
    expect(pdi.goals.remove(g.id)).toBe(false);
    expect(pdi.goals.update(g.id, { text: "De novo" })).toBeNull();
    expect(pdi.goals.remove(999_999)).toBe(false);
  });
});

describe("302 · Painel (regra 9, critério 7)", () => {
  it("todo traz goalId e goalText; as barras do Painel batem com as do PDI", () => {
    const g1 = goal("short", "Comunicação");
    const g2 = goal("short", "Arquitetura");
    const a = action(g1, "Ler livro", "2027-01-10");
    action(g2, "Curso", "2027-02-10");
    done(action(g2, "Feita", "2027-03-10"));
    const summary = p.dashboard(2026).pdi as unknown as {
      blocks: { term: Term; progress: number | null; done?: number; total?: number }[];
      todo: (Action & { goalText: string })[];
    };
    expect(summary.todo.map((t) => [t.title, t.goalId, t.goalText])).toEqual([
      ["Ler livro", g1.id, "Comunicação"],
      ["Curso", g2.id, "Arquitetura"],
    ]);
    expect(summary.todo[0]?.id).toBe(a.id);
    for (const b of pdi.get({ today: TODAY }).blocks) {
      const { goals: _goals, ...counts } = b;
      expect(summary.blocks.find((x) => x.term === b.term)).toEqual(counts);
    }
  });
});
