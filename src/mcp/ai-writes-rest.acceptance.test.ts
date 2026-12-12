// Ticket 604b · A IA registra, edita, apaga e restaura Resultado, Competência, Objetivo e Ação do PDI.
// Escrito ANTES do código. Costura MCP: Vitest + InMemoryTransport, pasta em .tmp/. Contrato em docs/specs/tests/604b.md.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { COMPETENCY_MESSAGES, isValidationError, OUTCOME_MESSAGES, PDI_MESSAGES } from "../core/index.ts";
import { call, createdId, makeRig, type Rig } from "../testing/mcp-writes.ts";

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig("604b-writes");
});
afterEach(async () => {
  await rig.close();
});

type Row = Record<string, unknown> & { id: number };
const p = () => rig.portfolio;
const trash = () => p().trash.list();
const inTrash = (kind: string, id: number) => trash().some((t) => t.kind === kind && t.id === id);
const stable = (rows: Row[]) => JSON.stringify(rows.map(({ updatedAt: _u, ...rest }) => rest));
const delivery = (title: string) => p().deliveries.create({ date: "2026-12-01", title });

const goals = (): Row[] =>
  p()
    .pdi.get()
    .blocks.flatMap((b) => b.goals.map((g) => ({ id: g.id, term: b.term, text: g.text }))) as unknown as Row[];
const actions = (): Row[] =>
  p()
    .pdi.get()
    .blocks.flatMap((b) => b.goals.flatMap((g) => g.actions)) as unknown as Row[];

type K = {
  kind: "outcome" | "competency" | "pdi_goal" | "pdi_action";
  label: string;
  list: () => Row[];
  /** Dados de criação (pode precisar de um item de apoio, por isso é uma função). */
  create: () => Record<string, unknown>;
  /** Campos do item que têm de bater com o que foi mandado (chave do item → valor esperado). */
  expect: (data: Record<string, unknown>) => Record<string, unknown>;
  edit: Record<string, unknown>;
  kept: string[];
  invalid: () => Record<string, unknown>;
  empty: () => Record<string, unknown>;
  create_core: (data: unknown) => unknown;
};

const KINDS: K[] = [
  {
    kind: "outcome",
    label: "Resultado",
    list: () => p().outcomes.list() as unknown as Row[],
    create: () => ({
      date: "2026-12-01",
      description: "Reduzi o atraso das filas em 30%",
      metric: "30%",
      deliveryIds: [delivery("E1").id, delivery("E2").id],
    }),
    expect: (d) => ({ date: d.date, description: d.description, metric: d.metric }),
    edit: { metric: "35%" },
    kept: ["date", "description", "deliveries"],
    invalid: () => ({ date: "2026-02-30", description: "x" }),
    empty: () => ({ date: "2026-12-01", description: "   " }),
    create_core: (d) => p().outcomes.create(d),
  },
  {
    kind: "competency",
    label: "Competência",
    list: () => p().competencies.list() as unknown as Row[],
    create: () => ({ name: "Liderança", type: "behavioral", currentLevel: 2, targetLevel: 4 }),
    expect: (d) => ({ ...d }),
    edit: { targetLevel: 5 },
    kept: ["name", "type", "currentLevel"],
    invalid: () => ({ name: "x", type: "inventado" }),
    empty: () => ({ name: "  ", type: "technical" }),
    create_core: (d) => p().competencies.create(d),
  },
  {
    kind: "pdi_goal",
    label: "Objetivo",
    list: goals,
    create: () => ({ term: "medium", text: "Virar tech lead" }),
    expect: (d) => ({ ...d }),
    edit: { text: "Virar líder técnico" },
    kept: ["term"],
    invalid: () => ({ term: "curtíssimo", text: "x" }),
    empty: () => ({ term: "short", text: "   " }),
    create_core: (d) => p().pdi.goals.create(d),
  },
  {
    kind: "pdi_action",
    label: "Ação",
    list: actions,
    create: () => ({
      goalId: p().pdi.goals.create({ term: "short", text: "Base" }).id,
      title: "Fazer o curso",
      dueDate: "2027-03-01",
    }),
    expect: (d) => ({ ...d }),
    edit: { status: "done" },
    kept: ["goalId", "title", "dueDate", "term"],
    invalid: () => ({
      goalId: p().pdi.goals.create({ term: "short", text: "Base" }).id,
      title: "x",
      dueDate: "31/12/2026",
    }),
    empty: () => ({
      goalId: p().pdi.goals.create({ term: "short", text: "Base" }).id,
      title: "   ",
      dueDate: "2027-01-01",
    }),
    create_core: (d) => p().pdi.actions.create(d),
  },
];

describe("604b · As ferramentas passam a aceitar os 8 tipos (critério 1)", () => {
  it("o enum de kind das 4 ferramentas tem os 8 tipos, nunca 'pdi', e a descrição ensina os campos dos tipos novos", async () => {
    const { tools } = await rig.client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "create_item",
      "delete_item",
      "list_items",
      "restore_item",
      "update_item",
    ]);
    for (const t of tools.filter((x) => x.name !== "list_items")) {
      const kind = ((t.inputSchema.properties ?? {}) as Record<string, { enum?: string[] }>).kind;
      expect([...(kind?.enum ?? [])].sort(), t.name).toEqual(
        ["appraisal", "competency", "course", "delivery", "feedback", "outcome", "pdi_action", "pdi_goal"].sort(),
      );
      expect(`${t.name} ${JSON.stringify(t.inputSchema)}`, t.name).not.toMatch(/purge|attachment|anexo|backup|cópia/i);
    }
    const create = tools.find((t) => t.name === "create_item");
    const doc = `${create?.description} ${JSON.stringify(create?.inputSchema)}`;
    for (const word of [
      "deliveryIds",
      "metric",
      "currentLevel",
      "targetLevel",
      "term",
      "goalId",
      "dueDate",
      "competencyId",
    ])
      expect(doc, word).toContain(word);
  });

  it("kind de tipo que não existe recusa e a frase lista os 8 tipos", async () => {
    const r = await call(rig.client, "create_item", { kind: "pdi", data: { term: "short", text: "x" } });
    expect(r.isError).toBe(true);
    for (const k of ["delivery", "feedback", "course", "outcome", "competency", "appraisal", "pdi_goal", "pdi_action"])
      expect(r.text, k).toContain(k);
    expect(trash()).toHaveLength(0);
    expect(goals()).toHaveLength(0);
  });
});

for (const k of KINDS) {
  describe(`604b · ${k.label} pela IA (critérios 1 e 2)`, () => {
    const created = async (data = k.create()) => {
      const r = await call(rig.client, "create_item", { kind: k.kind, data });
      expect(r.isError, r.text).toBe(false);
      return createdId(r);
    };
    const find = (id: number) => k.list().find((x) => x.id === id);

    it("Criar: o item existe no core com os mesmos campos que a tela grava", async () => {
      const data = k.create();
      const id = await created(data);
      const item = find(id) as Row;
      expect(item).toBeDefined();
      for (const [key, value] of Object.entries(k.expect(data))) expect(item[key], key).toEqual(value);
    });

    it("Editar 1 campo: só ele muda; os outros campos e as ligações ficam iguais", async () => {
      const id = await created();
      const before = { ...(find(id) as Row) };
      const r = await call(rig.client, "update_item", { kind: k.kind, id, data: k.edit });
      expect(r.isError, r.text).toBe(false);
      const after = find(id) as Row;
      for (const [key, value] of Object.entries(k.edit)) expect(after[key], key).toEqual(value);
      for (const key of k.kept) expect(after[key], key).toEqual(before[key]);
    });

    it("Apagar vai para a Lixeira (nunca some), o texto ensina a desfazer, e restaurar traz tudo igual", async () => {
      const id = await created();
      const before = { ...(find(id) as Row) };
      const del = await call(rig.client, "delete_item", { kind: k.kind, id });
      expect(del.isError, del.text).toBe(false);
      expect(del.text).toMatch(/restore_item/);
      expect(find(id)).toBeUndefined();
      expect(inTrash(k.kind, id)).toBe(true);
      const back = await call(rig.client, "restore_item", { kind: k.kind, id });
      expect(back.isError, back.text).toBe(false);
      expect(inTrash(k.kind, id)).toBe(false);
      const { updatedAt: _a, ...a } = find(id) as Row;
      const { updatedAt: _b, ...b } = before;
      expect(a).toEqual(b);
    });

    it("Erros (critério 4): dado inválido e campo vazio têm a mesma frase do core, em português, e nada é gravado", async () => {
      const count = k.list().length;
      for (const make of [k.invalid, k.empty]) {
        const data = make();
        let expected = "";
        try {
          k.create_core(data);
        } catch (error) {
          if (isValidationError(error)) expected = error.message;
        }
        expect(expected, "o core deve recusar este dado").not.toBe("");
        const before = k.list().length;
        const r = await call(rig.client, "create_item", { kind: k.kind, data });
        expect(r.isError).toBe(true);
        expect(r.text).toContain(expected);
        expect(r.text).not.toMatch(/\b(invalid|required|expected)\b/i);
        expect(k.list().length).toBe(before);
      }
      expect(k.list().length).toBe(count);
    });

    it("Erros: campo desconhecido lista os campos do tipo; id 999, id na Lixeira e id inválido não gravam", async () => {
      const id = await created();
      const snapshot = stable(k.list());
      const foo = await call(rig.client, "update_item", { kind: k.kind, id, data: { foo: "bar" } });
      expect(foo.isError).toBe(true);
      expect(foo.text).toContain("foo");
      expect(foo.text).toContain(Object.keys(k.create())[0] as string);
      const missing = await call(rig.client, "update_item", { kind: k.kind, id: 999, data: k.edit });
      expect(missing.isError).toBe(true);
      expect(missing.text).toMatch(/Não achei .* 999 \(ou está na Lixeira\)\./);
      for (const tool of ["delete_item", "restore_item"]) {
        expect((await call(rig.client, tool, { kind: k.kind, id: 999 })).isError, tool).toBe(true);
      }
      for (const bad of [0, -1, 1.5, "abc"])
        expect((await call(rig.client, "delete_item", { kind: k.kind, id: bad })).isError, String(bad)).toBe(true);
      await call(rig.client, "delete_item", { kind: k.kind, id });
      expect((await call(rig.client, "update_item", { kind: k.kind, id, data: k.edit })).isError).toBe(true);
      expect((await call(rig.client, "delete_item", { kind: k.kind, id })).isError).toBe(true);
      await call(rig.client, "restore_item", { kind: k.kind, id });
      expect((await call(rig.client, "restore_item", { kind: k.kind, id })).isError).toBe(true);
      expect(stable(k.list())).toBe(snapshot);
    });
  });
}

describe("604b · Resultado: as ligações com Entregas só mudam se vierem (critério 2)", () => {
  const make = async (ids: number[]) =>
    createdId(
      await call(rig.client, "create_item", {
        kind: "outcome",
        data: { date: "2026-12-01", description: "R", metric: "10%", deliveryIds: ids },
      }),
    );
  const linked = (id: number) =>
    (
      (p()
        .outcomes.list()
        .find((o) => o.id === id)?.deliveries ?? []) as Array<{ id: number }>
    )
      .map((d) => d.id)
      .sort();

  it("sem deliveryIds mantém as Entregas; com a lista troca; com [] limpa", async () => {
    const [a, b, c] = [delivery("A").id, delivery("B").id, delivery("C").id];
    const id = await make([a, b]);
    await call(rig.client, "update_item", { kind: "outcome", id, data: { description: "R2" } });
    expect(linked(id)).toEqual([a, b].sort());
    await call(rig.client, "update_item", { kind: "outcome", id, data: { deliveryIds: [c] } });
    expect(linked(id)).toEqual([c]);
    await call(rig.client, "update_item", { kind: "outcome", id, data: { deliveryIds: [] } });
    expect(linked(id)).toEqual([]);
  });

  it("Entrega que não existe ou está na Lixeira: recusa com a frase do core e não grava nada", async () => {
    const a = delivery("A");
    const gone = delivery("G");
    p().deliveries.remove(gone.id);
    const id = await make([a.id]);
    const before = stable(p().outcomes.list() as unknown as Row[]);
    for (const bad of [[999], [gone.id], [a.id, 999]]) {
      const r = await call(rig.client, "update_item", { kind: "outcome", id, data: { deliveryIds: bad } });
      expect(r.isError, JSON.stringify(bad)).toBe(true);
      expect(r.text).toContain(OUTCOME_MESSAGES.deliveryIdsInvalid);
    }
    const created = await call(rig.client, "create_item", {
      kind: "outcome",
      data: { date: "2026-12-01", description: "Novo", deliveryIds: [999] },
    });
    expect(created.isError).toBe(true);
    expect(p().outcomes.list()).toHaveLength(1);
    expect(stable(p().outcomes.list() as unknown as Row[])).toBe(before);
  });

  it("Entrega na Lixeira: editar o Resultado pela IA não perde a ligação; restaurar a Entrega a traz de volta", async () => {
    const [a, b] = [delivery("A").id, delivery("B").id];
    const id = await make([a, b]);
    p().deliveries.remove(a);
    expect(linked(id)).toEqual([b]); // a tela esconde a Entrega da Lixeira
    await call(rig.client, "update_item", { kind: "outcome", id, data: { description: "R3" } });
    await call(rig.client, "update_item", { kind: "outcome", id, data: { deliveryIds: [b] } });
    p().trash.restore("delivery", a);
    expect(linked(id)).toEqual([a, b].sort());
  });

  it("Apagar e restaurar o Resultado pela IA mantém as Entregas ligadas (e não apaga as Entregas)", async () => {
    const [a, b] = [delivery("A").id, delivery("B").id];
    const id = await make([a, b]);
    await call(rig.client, "delete_item", { kind: "outcome", id });
    expect(p().deliveries.list()).toHaveLength(2);
    await call(rig.client, "restore_item", { kind: "outcome", id });
    expect(linked(id)).toEqual([a, b].sort());
  });

  it("A métrica pode ser limpa com null ou texto vazio; o resto não muda", async () => {
    const id = await make([]);
    await call(rig.client, "update_item", { kind: "outcome", id, data: { metric: null } });
    expect(
      p()
        .outcomes.list()
        .find((o) => o.id === id),
    ).toMatchObject({ metric: null, description: "R" });
  });
});

describe("604b · Competência: edição parcial e ligações (critério 2)", () => {
  const make = async () =>
    createdId(
      await call(rig.client, "create_item", {
        kind: "competency",
        data: { name: "Python", type: "technical", currentLevel: 3, targetLevel: 5 },
      }),
    );
  const get = (id: number) =>
    p()
      .competencies.list()
      .find((c) => c.id === id);

  it("Editar só o nome mantém tipo e níveis; mandar nível null limpa só esse nível", async () => {
    const id = await make();
    await call(rig.client, "update_item", { kind: "competency", id, data: { name: "Python 3" } });
    expect(get(id)).toMatchObject({ name: "Python 3", type: "technical", currentLevel: 3, targetLevel: 5 });
    await call(rig.client, "update_item", { kind: "competency", id, data: { currentLevel: null } });
    expect(get(id)).toMatchObject({ currentLevel: null, targetLevel: 5 });
  });

  it("Nome repetido (sem diferenciar maiúsculas) e nível fora de 1 a 5 são recusados com a frase do core; nada muda", async () => {
    await make();
    const other = createdId(
      await call(rig.client, "create_item", { kind: "competency", data: { name: "Go", type: "technical" } }),
    );
    const dup = await call(rig.client, "create_item", {
      kind: "competency",
      data: { name: " python ", type: "behavioral" },
    });
    expect(dup.isError).toBe(true);
    expect(dup.text).toContain(COMPETENCY_MESSAGES.duplicate);
    const rename = await call(rig.client, "update_item", { kind: "competency", id: other, data: { name: "PYTHON" } });
    expect(rename.isError).toBe(true);
    expect(rename.text).toContain(COMPETENCY_MESSAGES.duplicate);
    const level = await call(rig.client, "update_item", { kind: "competency", id: other, data: { targetLevel: 9 } });
    expect(level.isError).toBe(true);
    expect(level.text).toContain(COMPETENCY_MESSAGES.level);
    expect(get(other)).toMatchObject({ name: "Go", targetLevel: null });
    expect(p().competencies.list()).toHaveLength(2);
  });

  it("Apagar manda à Lixeira sem apagar as etiquetas: a Entrega deixa de mostrar e, ao restaurar, volta a mostrar", async () => {
    const id = await make();
    const d = createdId(
      await call(rig.client, "create_item", {
        kind: "delivery",
        data: { date: "2026-12-01", title: "Com etiqueta", competencies: ["Python"] },
      }),
    );
    const tags = () =>
      (p().deliveries.list() as unknown as Array<{ id: number; competencies?: string[] }>).find((x) => x.id === d)
        ?.competencies ?? [];
    expect(tags()).toEqual(["Python"]);
    await call(rig.client, "delete_item", { kind: "competency", id });
    expect(tags()).toEqual([]);
    await call(rig.client, "restore_item", { kind: "competency", id });
    expect(tags()).toEqual(["Python"]);
  });

  it("Restaurar com o nome já usado por outra Competência ativa: erro com a frase do core e nada muda", async () => {
    const id = await make();
    await call(rig.client, "delete_item", { kind: "competency", id });
    await call(rig.client, "create_item", { kind: "competency", data: { name: "python", type: "technical" } });
    const r = await call(rig.client, "restore_item", { kind: "competency", id });
    expect(r.isError).toBe(true);
    expect(r.text).toContain(COMPETENCY_MESSAGES.restoreClash);
    expect(inTrash("competency", id)).toBe(true);
    expect(p().competencies.list()).toHaveLength(1);
  });
});

describe("604b · Objetivo: prazo fixo, Ações vão junto à Lixeira (critérios 2 e 3)", () => {
  const goal = async (term = "short", text = "Meta") =>
    createdId(await call(rig.client, "create_item", { kind: "pdi_goal", data: { term, text } }));
  const act = (goalId: number, title: string) => p().pdi.actions.create({ goalId, title, dueDate: "2027-05-01" });

  it("Editar o texto não muda o prazo; mandar term na edição não muda o prazo do Objetivo", async () => {
    const id = await goal("long", "Longo");
    await call(rig.client, "update_item", { kind: "pdi_goal", id, data: { text: "Longo 2" } });
    await call(rig.client, "update_item", { kind: "pdi_goal", id, data: { term: "short", text: "Longo 3" } });
    expect(goals().find((g) => g.id === id)).toMatchObject({ term: "long" });
  });

  it("Apagar o Objetivo leva as Ações; na Lixeira só ele aparece; restaurar devolve o Objetivo e as Ações", async () => {
    const id = await goal();
    const a = act(id, "A1");
    const b = act(id, "A2");
    const del = await call(rig.client, "delete_item", { kind: "pdi_goal", id });
    expect(del.isError, del.text).toBe(false);
    expect(actions()).toHaveLength(0);
    expect(trash().filter((t) => t.kind === "pdi_goal" && t.id === id)).toHaveLength(1);
    expect(trash().some((t) => t.kind === "pdi_action")).toBe(false);
    const back = await call(rig.client, "restore_item", { kind: "pdi_goal", id });
    expect(back.isError, back.text).toBe(false);
    expect(
      actions()
        .map((x) => x.id)
        .sort(),
    ).toEqual([a.id, b.id].sort());
  });

  it("Ação apagada antes de o Objetivo ir para a Lixeira continua na Lixeira quando o Objetivo volta", async () => {
    const id = await goal();
    const keep = act(id, "Fica");
    const gone = act(id, "Apagada antes");
    await call(rig.client, "delete_item", { kind: "pdi_action", id: gone.id });
    await call(rig.client, "delete_item", { kind: "pdi_goal", id });
    await call(rig.client, "restore_item", { kind: "pdi_goal", id });
    expect(actions().map((x) => x.id)).toEqual([keep.id]);
    expect(inTrash("pdi_action", gone.id)).toBe(true);
  });

  it("Ação de Objetivo que está na Lixeira: a IA não edita, não apaga nem restaura (erro, nada muda)", async () => {
    const id = await goal();
    const a = act(id, "Presa");
    await call(rig.client, "delete_item", { kind: "pdi_goal", id });
    for (const [tool, args] of [
      ["update_item", { data: { status: "done" } }],
      ["delete_item", {}],
      ["restore_item", {}],
    ] as const) {
      const r = await call(rig.client, tool, { kind: "pdi_action", id: a.id, ...args });
      expect(r.isError, tool).toBe(true);
    }
    expect(actions()).toHaveLength(0);
    await call(rig.client, "restore_item", { kind: "pdi_goal", id });
    expect(actions()[0]).toMatchObject({ id: a.id, status: "todo" });
  });
});

describe("604b · Ação do PDI: 'marca a Ação como feita' e ligações (critérios 1 e 2)", () => {
  let goalId = 0;
  let otherSame = 0;
  let otherTerm = 0;
  beforeEach(() => {
    goalId = p().pdi.goals.create({ term: "short", text: "G1" }).id;
    otherSame = p().pdi.goals.create({ term: "short", text: "G2" }).id;
    otherTerm = p().pdi.goals.create({ term: "long", text: "G3" }).id;
  });
  const make = async (extra: Record<string, unknown> = {}) =>
    createdId(
      await call(rig.client, "create_item", {
        kind: "pdi_action",
        data: { goalId, title: "Ler o livro", dueDate: "2027-03-01", ...extra },
      }),
    );
  const get = (id: number) => actions().find((a) => a.id === id) as Row;

  it("nasce 'A fazer' no prazo do Objetivo; marcar como feita muda só a situação", async () => {
    const id = await make();
    expect(get(id)).toMatchObject({ status: "todo", term: "short", goalId });
    await call(rig.client, "update_item", { kind: "pdi_action", id, data: { status: "done" } });
    expect(get(id)).toMatchObject({ status: "done", title: "Ler o livro", dueDate: "2027-03-01", goalId });
  });

  it("situação fora de A fazer, Em andamento e Feita é recusada com a frase do core", async () => {
    const id = await make();
    const r = await call(rig.client, "update_item", { kind: "pdi_action", id, data: { status: "quase" } });
    expect(r.isError).toBe(true);
    expect(r.text).toContain(PDI_MESSAGES.statusInvalid);
    expect(get(id).status).toBe("todo");
  });

  it("Objetivo que não existe, que está na Lixeira ou de outro prazo: recusa com a frase do core, nada muda", async () => {
    const id = await make();
    const bad = await call(rig.client, "create_item", {
      kind: "pdi_action",
      data: { goalId: 999, title: "X", dueDate: "2027-03-01" },
    });
    expect(bad.isError).toBe(true);
    expect(bad.text).toContain(PDI_MESSAGES.goalChoose);
    const far = await call(rig.client, "update_item", { kind: "pdi_action", id, data: { goalId: otherTerm } });
    expect(far.isError).toBe(true);
    expect(far.text).toContain(PDI_MESSAGES.goalOtherTerm);
    expect(get(id).goalId).toBe(goalId);
    const ok = await call(rig.client, "update_item", { kind: "pdi_action", id, data: { goalId: otherSame } });
    expect(ok.isError, ok.text).toBe(false);
    expect(get(id).goalId).toBe(otherSame);
    expect(actions()).toHaveLength(1);
  });

  it("Competência: sem competencyId mantém a ligação; com outro id troca; com null tira; Competência da Lixeira é recusada", async () => {
    const c1 = p().competencies.create({ name: "Go", type: "technical" });
    const c2 = p().competencies.create({ name: "Rust", type: "technical" });
    const gone = p().competencies.create({ name: "Velha", type: "technical" });
    p().competencies.remove(gone.id);
    const id = await make({ competencyId: c1.id });
    expect(get(id)).toMatchObject({ competencyId: c1.id, competencyName: "Go" });
    await call(rig.client, "update_item", { kind: "pdi_action", id, data: { title: "Ler o livro 2" } });
    expect(get(id)).toMatchObject({ competencyId: c1.id, title: "Ler o livro 2" });
    await call(rig.client, "update_item", { kind: "pdi_action", id, data: { competencyId: c2.id } });
    expect(get(id)).toMatchObject({ competencyId: c2.id });
    const bad = await call(rig.client, "update_item", { kind: "pdi_action", id, data: { competencyId: gone.id } });
    expect(bad.isError).toBe(true);
    expect(get(id)).toMatchObject({ competencyId: c2.id });
    await call(rig.client, "update_item", { kind: "pdi_action", id, data: { competencyId: null } });
    expect(get(id)).toMatchObject({ competencyId: null, competencyName: null });
  });

  it("Competência na Lixeira: editar a Ação pela IA não perde a ligação; restaurar a Competência a traz de volta", async () => {
    const c = p().competencies.create({ name: "Go", type: "technical" });
    const id = await make({ competencyId: c.id });
    p().competencies.remove(c.id);
    expect(get(id).competencyId).toBeNull();
    await call(rig.client, "update_item", { kind: "pdi_action", id, data: { status: "doing" } });
    p().trash.restore("competency", c.id);
    expect(get(id)).toMatchObject({ competencyId: c.id, status: "doing" });
  });
});

describe("604b · Cópia antes de gravar vale para os tipos novos (critério 5)", () => {
  it("a 1ª gravação de cada tipo novo cria ia/ com o estado de ANTES; as seguintes, dentro de 1 hora, não criam outra", async () => {
    const { existsSync, readdirSync } = await import("node:fs");
    const iaDir = join(rig.backupDir, "ia");
    expect(existsSync(iaDir)).toBe(false);
    const g = await call(rig.client, "create_item", { kind: "pdi_goal", data: { term: "short", text: "Meta" } });
    expect(g.isError, g.text).toBe(false);
    expect(readdirSync(iaDir)).toHaveLength(1);
    for (const [kind, data] of [
      ["competency", { name: "Go", type: "technical" }],
      ["outcome", { date: "2026-12-01", description: "R" }],
      ["pdi_action", { goalId: createdId(g), title: "A", dueDate: "2027-01-01" }],
    ] as const) {
      rig.clock.now = new Date(rig.clock.now.getTime() + 10 * 60_000);
      expect((await call(rig.client, "create_item", { kind, data })).isError, kind).toBe(false);
    }
    expect(readdirSync(iaDir)).toHaveLength(1);
    rig.clock.now = new Date(rig.clock.now.getTime() + 61 * 60_000);
    await call(rig.client, "delete_item", { kind: "pdi_goal", id: createdId(g) });
    expect(readdirSync(iaDir)).toHaveLength(2);
  });

  it("cópia que falha (pasta de cópias é um arquivo): os 4 tipos novos voltam com erro em português e nada é gravado", async () => {
    const asFile = join(rig.root, "nao-e-pasta");
    writeFileSync(asFile, "oi");
    const c = await rig.connect({ backupDir: asFile });
    const goal = p().pdi.goals.create({ term: "short", text: "Já existe" });
    const comp = p().competencies.create({ name: "Já existe", type: "technical" });
    const out = p().outcomes.create({ date: "2026-12-01", description: "Já existe" });
    const act = p().pdi.actions.create({ goalId: goal.id, title: "Já existe", dueDate: "2027-01-01" });
    const before = JSON.stringify([goals(), actions(), p().competencies.list(), p().outcomes.list()]);
    for (const [kind, id, data] of [
      ["pdi_goal", goal.id, { text: "Mudou" }],
      ["pdi_action", act.id, { status: "done" }],
      ["competency", comp.id, { name: "Mudou" }],
      ["outcome", out.id, { description: "Mudou" }],
    ] as const) {
      for (const [tool, args] of [
        ["create_item", { data: kind === "pdi_goal" ? { term: "short", text: "Novo" } : data }],
        ["update_item", { id, data }],
        ["delete_item", { id }],
      ] as const) {
        const r = await call(c, tool, { kind, ...args });
        expect(r.isError, `${tool} ${kind}`).toBe(true);
        expect(r.text, `${tool} ${kind}`).toMatch(/cópia de segurança/);
      }
    }
    expect(JSON.stringify([goals(), actions(), p().competencies.list(), p().outcomes.list()])).toBe(before);
    expect(trash()).toHaveLength(0);
  });
});
