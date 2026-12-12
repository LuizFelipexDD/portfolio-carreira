// Ticket 601b · Core: etiquetas "competencies" em Entrega, Curso e Feedback, Competência na Ação do PDI e os 4
// campos da Entrega (critérios 2, 3, 4, 5 e 10). Escrito ANTES do código; contrato em docs/specs/tests/601b.md.
// Dados só numa pasta temporária (vitest.config.ts aponta o tmpdir para .tmp/).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isValidationError, openPortfolio, type Portfolio, TRASH_RETENTION_DAYS } from "./index.ts";

const DAY = 24 * 60 * 60 * 1000;
const TABLES = [
  "competency",
  "delivery_competency",
  "course_competency",
  "feedback_competency",
  "pdi_action_competency",
];

type Tagged = { id: number; competencies: string[] };
type Delivery = Tagged & {
  title: string;
  date: string;
  whatWasDone: string | null;
  valueDelivered: string | null;
  challenges: string | null;
  howSolved: string | null;
};
type Comp = { id: number; name: string; type: string; currentLevel: number | null; targetLevel: number | null };
type Detail = Comp & {
  evidences: { kind: string; id: number; title: string; date: string }[];
  actions: { id: number }[];
};
type Api<T> = {
  create(i: unknown): T;
  update(id: number, i: unknown): T | null;
  list(...a: unknown[]): T[];
  remove(id: number): boolean;
};
type Action = { id: number; competencyId: number | null; competencyName: string | null };

let dataDir: string;
let p: Portfolio;
const co = () =>
  (
    p as unknown as {
      competencies: {
        create(i: unknown): Comp;
        list(): Comp[];
        get(id: number): Detail | null;
        remove(id: number): boolean;
      };
    }
  ).competencies;
const deliveries = () => p.deliveries as unknown as Api<Delivery>;
const courses = () => (p as unknown as { courses: Api<Tagged> }).courses;
const feedbacks = () => (p as unknown as { feedbacks: Api<Tagged> }).feedbacks;
const actions = () => p.pdi.actions as unknown as Api<Action>;
const python = () => co().create({ name: "Python", type: "technical", currentLevel: 3, targetLevel: 4 });
const delivery = (extra: Record<string, unknown> = {}) =>
  deliveries().create({ date: "2026-12-01", title: "Fila de pagamentos", ...extra });
const goal = () => p.pdi.goals.create({ term: "short", text: "Falar melhor" });

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-601b-core-"));
  p = openPortfolio({ dataDir });
});
afterEach(() => {
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

function raw<T>(fn: (db: Database.Database) => T): T {
  const db = new Database(join(dataDir, "portfolio.db"));
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const counts = () =>
  Object.fromEntries(
    TABLES.map((t) => [t, raw((db) => (db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n)]),
  );
function fieldsOf(fn: () => unknown): Record<string, string> {
  try {
    fn();
  } catch (error) {
    if (isValidationError(error)) return error.fields;
    throw error;
  }
  throw new Error("Esperava um erro de validação, mas gravou.");
}

describe("601b · Core · etiquetas na Entrega (critérios 2 e 3)", () => {
  it("Critério 2 · a etiqueta 'python' liga à Competência Python existente, sem duplicar, e vira evidência", () => {
    const c = python();
    const d = delivery({ competencies: ["python"] });
    expect(d.competencies).toEqual(["Python"]); // devolve o nome da Competência, não o texto digitado
    expect(
      co()
        .list()
        .filter((x) => x.name.toLowerCase() === "python"),
    ).toHaveLength(1);
    expect(co().get(c.id)?.evidences).toMatchObject([{ kind: "delivery", id: d.id, title: "Fila de pagamentos" }]);
    expect(
      deliveries()
        .list()
        .find((x) => x.id === d.id)?.competencies,
    ).toEqual(["Python"]);
  });

  it("Critério 2 · 'python', ' PYTHON ' e 'Python' juntos dão um só vínculo e uma só Competência", () => {
    python();
    const d = delivery({ competencies: ["python", " PYTHON ", "Python"] });
    expect(d.competencies).toEqual(["Python"]);
    expect(counts()).toMatchObject({ competency: 1, delivery_competency: 1 });
  });

  it("Critério 2 · acento conta: 'Ética' e 'ÉTICA' são a mesma; 'Etica' é outra", () => {
    const d = delivery({ competencies: ["Ética", "ÉTICA", "Etica"] });
    expect(d.competencies).toHaveLength(2);
    expect(co().list()).toHaveLength(2);
  });

  it("Critério 3 · etiqueta nova cria Competência técnica sem nível e liga", () => {
    python();
    const d = delivery({ competencies: ["Python", "Go"] });
    expect([...d.competencies].sort()).toEqual(["Go", "Python"]);
    const go = co()
      .list()
      .find((x) => x.name === "Go");
    expect(go).toMatchObject({ type: "technical", currentLevel: null, targetLevel: null });
    expect(co().get(go?.id as number)?.evidences).toHaveLength(1);
  });

  it("As etiquetas voltam em ordem alfabética (pt-BR), não na ordem digitada", () => {
    const d = delivery({ competencies: ["Zeta", "Água", "Beta"] });
    expect(d.competencies).toEqual(["Água", "Beta", "Zeta"]);
  });

  it("Transação · título vazio com ['Rust'] não grava Rust, nem ligação, nem Entrega", () => {
    python();
    const before = counts();
    const nDeliveries = deliveries().list().length;
    expect(Object.keys(fieldsOf(() => delivery({ title: "", competencies: ["Rust"] })))).toContain("title");
    expect(counts()).toEqual(before);
    expect(deliveries().list()).toHaveLength(nDeliveries);
  });

  it("Transação · uma etiqueta inválida (121 letras) junto de uma nova: nada fica, nem a nova", () => {
    const before = counts();
    const f = fieldsOf(() => delivery({ competencies: ["Go", "x".repeat(121)] }));
    expect(f).toHaveProperty("competencies");
    expect(counts()).toEqual(before);
    expect(co().list()).toEqual([]);
  });

  it("Transação · editar com título vazio e etiqueta nova não cria a Competência nem muda as ligações", () => {
    const d = delivery({ competencies: ["Python"] });
    const before = counts();
    expect(Object.keys(fieldsOf(() => deliveries().update(d.id, { title: "", competencies: ["Rust"] })))).toContain(
      "title",
    );
    expect(counts()).toEqual(before);
    expect(
      deliveries()
        .list()
        .find((x) => x.id === d.id)?.competencies,
    ).toEqual(["Python"]);
  });

  it("Limites · 120 letras e 20 nomes passam; 121 letras e 21 nomes dão erro em fields.competencies", () => {
    expect(delivery({ competencies: ["a".repeat(120)] }).competencies).toHaveLength(1);
    const twenty = Array.from({ length: 20 }, (_, i) => `Etiqueta ${i}`);
    expect(delivery({ competencies: twenty }).competencies).toHaveLength(20);
    expect(fieldsOf(() => delivery({ competencies: ["a".repeat(121)] }))).toHaveProperty("competencies");
    expect(fieldsOf(() => delivery({ competencies: [...twenty, "Etiqueta 21"] }))).toHaveProperty("competencies");
    expect(fieldsOf(() => delivery({ competencies: "python" }))).toHaveProperty("competencies"); // tem de ser lista
  });

  it("Etiquetas vazias ou só com espaços são ignoradas", () => {
    expect(delivery({ competencies: ["", "   ", "Go"] }).competencies).toEqual(["Go"]);
  });

  it("Sem 'competencies' ao criar: lista vazia", () => {
    expect(delivery().competencies).toEqual([]);
  });
});

describe("601b · Core · editar etiquetas e Lixeira", () => {
  it("Ausente ao editar mantém as ligações; [] limpa; lista troca", () => {
    const d = delivery({ competencies: ["Python", "Go"] });
    expect(deliveries().update(d.id, { date: "2026-12-02", title: "Novo título" })?.competencies).toEqual([
      "Go",
      "Python",
    ]);
    expect(
      deliveries().update(d.id, { date: "2026-12-02", title: "Novo título", competencies: ["Rust"] })?.competencies,
    ).toEqual(["Rust"]);
    expect(
      deliveries().update(d.id, { date: "2026-12-02", title: "Novo título", competencies: [] })?.competencies,
    ).toEqual([]);
    expect(counts().delivery_competency).toBe(0);
    expect(co().list().length).toBe(3); // as Competências continuam; só a ligação sai
  });

  it("Apagar a Competência tira a etiqueta da Entrega e das evidências; restaurar traz tudo igual", () => {
    const c = python();
    const d = delivery({ competencies: ["Python"] });
    co().remove(c.id);
    expect(
      deliveries()
        .list()
        .find((x) => x.id === d.id)?.competencies,
    ).toEqual([]);
    expect(co().get(c.id)).toBeNull();
    p.trash.restore("competency", c.id);
    expect(
      deliveries()
        .list()
        .find((x) => x.id === d.id)?.competencies,
    ).toEqual(["Python"]);
    expect(
      co()
        .get(c.id)
        ?.evidences.map((e) => e.id),
    ).toEqual([d.id]);
  });

  it("Apagar a Entrega tira a evidência; restaurar traz de volta com a etiqueta", () => {
    const c = python();
    const d = delivery({ competencies: ["Python"] });
    deliveries().remove(d.id);
    expect(co().get(c.id)?.evidences).toEqual([]);
    p.trash.restore("delivery", d.id);
    expect(
      co()
        .get(c.id)
        ?.evidences.map((e) => e.id),
    ).toEqual([d.id]);
    expect(
      deliveries()
        .list()
        .find((x) => x.id === d.id)?.competencies,
    ).toEqual(["Python"]);
  });

  it("Purge (+31 dias) zera as ligações do item purgado e mantém as outras", () => {
    python();
    const gone = delivery({ competencies: ["Python"] });
    const kept = delivery({ title: "Outra", competencies: ["Python"] });
    deliveries().remove(gone.id);
    expect(p.trash.purge(new Date(Date.now() + (TRASH_RETENTION_DAYS + 1) * DAY))).toBeGreaterThan(0);
    expect(counts().delivery_competency).toBe(1);
    expect(
      deliveries()
        .list()
        .find((x) => x.id === kept.id)?.competencies,
    ).toEqual(["Python"]);
  });

  it("Etiqueta nova com o nome de uma Competência na Lixeira cria outra ativa (sem tocar na apagada)", () => {
    const c = python();
    co().remove(c.id);
    const d = delivery({ competencies: ["Python"] });
    expect(d.competencies).toEqual(["Python"]);
    expect(co().list()).toHaveLength(1);
    expect(co().list()[0]?.id).not.toBe(c.id);
  });
});

describe("601b · Core · Curso e Feedback (critério 4)", () => {
  it("Curso com ferramentas e Feedback com competências citadas ligam e aparecem nas evidências, do mais recente ao mais antigo", () => {
    const c = python();
    const dl = delivery({ date: "2026-12-01", competencies: ["Python"] });
    const fb = feedbacks().create({
      date: "2026-12-20",
      said: "Bom código Python",
      type: "praise",
      competencies: ["python"],
    });
    const cs = courses().create({
      name: "Python avançado",
      status: "completed",
      completedOn: "2026-12-10",
      competencies: ["PYTHON"],
    });
    expect(fb.competencies).toEqual(["Python"]);
    expect(cs.competencies).toEqual(["Python"]);
    expect(
      co()
        .get(c.id)
        ?.evidences.map((e) => [e.kind, e.id]),
    ).toEqual([
      ["feedback", fb.id],
      ["course", cs.id],
      ["delivery", dl.id],
    ]);
  });

  it("Curso e Feedback: etiqueta nova cria técnica sem nível; ausente mantém; [] limpa", () => {
    const fb = feedbacks().create({ date: "2026-12-20", said: "Falou bem", competencies: ["Comunicação"] });
    expect(co().list()[0]).toMatchObject({ name: "Comunicação", type: "technical", currentLevel: null });
    expect(feedbacks().update(fb.id, { date: "2026-12-20", said: "Falou muito bem" })?.competencies).toEqual([
      "Comunicação",
    ]);
    expect(
      feedbacks().update(fb.id, { date: "2026-12-20", said: "Falou muito bem", competencies: [] })?.competencies,
    ).toEqual([]);
    const cs = courses().create({ name: "Kubernetes", status: "in_progress", competencies: ["Kubernetes"] });
    expect(courses().update(cs.id, { name: "Kubernetes", status: "in_progress" })?.competencies).toEqual([
      "Kubernetes",
    ]);
    expect(
      courses().update(cs.id, { name: "Kubernetes", status: "in_progress", competencies: [] })?.competencies,
    ).toEqual([]);
  });

  it("Transação · Curso sem nome e Feedback sem texto, com etiqueta nova, não gravam nada", () => {
    const before = counts();
    expect(
      fieldsOf(() => courses().create({ name: "", status: "in_progress", competencies: ["Rust"] })),
    ).toHaveProperty("name");
    expect(fieldsOf(() => feedbacks().create({ date: "2026-12-20", said: "", competencies: ["Rust"] }))).toHaveProperty(
      "said",
    );
    expect(counts()).toEqual(before);
  });

  it("Item na Lixeira não aparece nas evidências e volta ao restaurar", () => {
    const c = python();
    const fb = feedbacks().create({ date: "2026-12-20", said: "Bom", competencies: ["Python"] });
    const cs = courses().create({ name: "Curso", status: "in_progress", competencies: ["Python"] });
    feedbacks().remove(fb.id);
    courses().remove(cs.id);
    expect(co().get(c.id)?.evidences).toEqual([]);
    p.trash.restore("feedback", fb.id);
    p.trash.restore("course", cs.id);
    expect(co().get(c.id)?.evidences).toHaveLength(2);
  });
});

describe("601b · Core · Competência na Ação do PDI (critério 5)", () => {
  it("Ação com competencyId aparece com a Competência e nas ações da Competência", () => {
    const c = python();
    const a = actions().create({ goalId: goal().id, title: "Estudar", dueDate: "2027-01-30", competencyId: c.id });
    expect(a).toMatchObject({ competencyId: c.id, competencyName: "Python" });
    expect(
      co()
        .get(c.id)
        ?.actions.map((x) => x.id),
    ).toEqual([a.id]);
    expect(co().get(c.id)?.evidences).toEqual([]); // Ação não é evidência
  });

  it("Ação sem Competência (ausente ou null) continua válida", () => {
    const g = goal();
    expect(actions().create({ goalId: g.id, title: "A", dueDate: "2027-01-30" })).toMatchObject({
      competencyId: null,
      competencyName: null,
    });
    expect(
      actions().create({ goalId: g.id, title: "B", dueDate: "2027-01-30", competencyId: null }).competencyId,
    ).toBeNull();
  });

  it("competencyId inexistente, na Lixeira ou que não é número dá erro de validação e não grava a Ação", () => {
    const c = python();
    const g = goal();
    co().remove(c.id);
    const before = counts();
    for (const bad of [9999, c.id, "1", 1.5, 0, -1]) {
      expect(
        fieldsOf(() => actions().create({ goalId: g.id, title: "X", dueDate: "2027-01-30", competencyId: bad })),
        String(bad),
      ).toHaveProperty("competencyId");
    }
    expect(counts()).toEqual(before);
    expect(
      p.pdi
        .get()
        .blocks.flatMap((b) => b.goals ?? [])
        .flatMap((x) => x.actions.map((a) => a.title)),
    ).not.toContain("X");
  });

  it("Editar: ausente mantém, outro id troca, null tira", () => {
    const g = goal();
    const c1 = python();
    const c2 = co().create({ name: "Go", type: "technical" });
    const a = actions().create({ goalId: g.id, title: "Estudar", dueDate: "2027-01-30", competencyId: c1.id });
    expect(actions().update(a.id, { title: "Estudar mais" })?.competencyId).toBe(c1.id);
    expect(actions().update(a.id, { competencyId: c2.id })).toMatchObject({
      competencyId: c2.id,
      competencyName: "Go",
    });
    expect(actions().update(a.id, { competencyId: null })).toMatchObject({ competencyId: null, competencyName: null });
    expect(counts().pdi_action_competency).toBe(0);
  });

  it("Competência apagada some do cartão da Ação e volta ao restaurar", () => {
    const c = python();
    const a = actions().create({ goalId: goal().id, title: "Estudar", dueDate: "2027-01-30", competencyId: c.id });
    co().remove(c.id);
    const shown = () =>
      p.pdi
        .get()
        .blocks.flatMap((b) => b.goals ?? [])
        .flatMap((x) => x.actions)
        .find((x) => x.id === a.id) as unknown as Action;
    expect(shown().competencyId).toBeNull();
    p.trash.restore("competency", c.id);
    expect(shown()).toMatchObject({ competencyId: c.id, competencyName: "Python" });
  });
});

describe("601b · Core · campos da Entrega do Brief (critério 10)", () => {
  const FOUR = {
    whatWasDone: "Migrei a fila para o broker novo",
    valueDelivered: "Menos atraso nos pagamentos",
    challenges: "Mensagens duplicadas",
    howSolved: "Chave de idempotência",
  };

  it("Salva e devolve os 4 campos, na criação, na lista e na edição", () => {
    const d = delivery(FOUR);
    expect(d).toMatchObject(FOUR);
    expect(
      deliveries()
        .list()
        .find((x) => x.id === d.id),
    ).toMatchObject(FOUR);
    const edited = deliveries().update(d.id, {
      date: "2026-12-01",
      title: "Fila de pagamentos",
      ...FOUR,
      challenges: "Outro desafio",
    });
    expect(edited).toMatchObject({ ...FOUR, challenges: "Outro desafio" });
  });

  it("Sem os campos, ou em branco, ficam null; texto é aparado", () => {
    expect(delivery()).toMatchObject({ whatWasDone: null, valueDelivered: null, challenges: null, howSolved: null });
    expect(delivery({ whatWasDone: "   ", howSolved: "  Com espaços  " })).toMatchObject({
      whatWasDone: null,
      howSolved: "Com espaços",
    });
  });

  it("Editar sem os campos mantém o que estava gravado", () => {
    const d = delivery(FOUR);
    expect(deliveries().update(d.id, { date: "2026-12-03", title: "Só mudei o título" })).toMatchObject(FOUR);
  });

  it("Entrega antiga (colunas vazias, sem ligação) continua igual", () => {
    raw((db) =>
      db
        .prepare(
          "INSERT INTO delivery (date, title, created_at, updated_at) VALUES ('2026-01-05', 'Antiga', '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z')",
        )
        .run(),
    );
    expect(
      deliveries()
        .list()
        .find((x) => x.title === "Antiga"),
    ).toMatchObject({
      date: "2026-01-05",
      whatWasDone: null,
      valueDelivered: null,
      challenges: null,
      howSolved: null,
      competencies: [],
    });
  });

  it("Texto de mais de 5000 caracteres dá erro no próprio campo (limite dos outros textos)", () => {
    expect(fieldsOf(() => delivery({ challenges: "x".repeat(5001) }))).toHaveProperty("challenges");
    expect(delivery({ challenges: "x".repeat(5000) }).challenges).toHaveLength(5000);
  });
});
