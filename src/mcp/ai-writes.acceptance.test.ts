// Ticket 604a · A IA registra, edita, apaga e restaura (Entrega, Feedback, Curso, Avaliação), escrito ANTES do código.
// Costura MCP: Vitest + InMemoryTransport, pasta em .tmp/. Contrato em docs/specs/tests/604a.md e ADR 0010.
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isValidationError } from "../core/index.ts";
import { call, createdId, makeRig, type Rig } from "../testing/mcp-writes.ts";

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig("604a-writes");
});
afterEach(async () => {
  await rig.close();
});

type Row = Record<string, unknown> & { id: number };
const p = () => rig.portfolio;
const trash = () => p().trash.list();
const inTrash = (kind: string, id: number) => trash().some((t) => t.kind === kind && t.id === id);

const COLLECTION = {
  delivery: "deliveries",
  feedback: "feedbacks",
  course: "courses",
  appraisal: "appraisals",
} as const;
// Restaurar da Lixeira muda updatedAt (regra do core, trash.acceptance): o resto do item tem de ficar idêntico.
const stable = (rows: Row[]) => JSON.stringify(rows.map(({ updatedAt: _u, ...rest }) => rest));

const KINDS = [
  {
    kind: "delivery",
    label: "Entrega",
    list: (): Row[] => p().deliveries.list() as unknown as Row[],
    create: {
      date: "2026-12-01",
      title: "Fila de pagamentos",
      whatWasDone: "Migrei a fila",
      valueDelivered: "Menos atraso",
      challenges: "Duplicadas",
      howSolved: "Idempotência",
      competencies: ["Python", "Go"],
    },
    edit: { title: "Fila nova" },
    kept: ["date", "whatWasDone", "valueDelivered", "challenges", "howSolved", "competencies"],
    invalid: { date: "2026-02-30", title: "x" },
    empty: { date: "2026-12-01", title: "   " },
  },
  {
    kind: "feedback",
    label: "Feedback",
    list: (): Row[] => p().feedbacks.list() as unknown as Row[],
    create: { date: "2026-12-01", said: "Ótima condução", type: "praise", giver: "Ana", competencies: ["Liderança"] },
    edit: { said: "Condução excelente" },
    kept: ["date", "type", "giver", "competencies"],
    invalid: { date: "31/12/2026", said: "x" },
    empty: { date: "2026-12-01", said: "" },
  },
  {
    kind: "course",
    label: "Curso",
    list: (): Row[] => p().courses.list() as unknown as Row[],
    create: { name: "Kubernetes", status: "in_progress", institution: "Alura", competencies: ["Kubernetes"] },
    edit: { hours: 40 },
    kept: ["name", "status", "institution", "competencies"],
    invalid: { name: "x", status: "inventado" },
    empty: { name: "", status: "in_progress" },
  },
  {
    kind: "appraisal",
    label: "Avaliação",
    list: (): Row[] => p().appraisals.list() as unknown as Row[],
    create: {
      cycle: "2026.2",
      grade: "Atende",
      strengths: "Entrega consistente",
      periodStart: "2026-07-01",
      periodEnd: "2026-12-31",
    },
    edit: { summary: "Bom ciclo" },
    kept: ["cycle", "grade", "strengths", "periodStart", "periodEnd"],
    invalid: { cycle: "2026.2", periodStart: "2026-12-31", periodEnd: "2026-07-01" },
    empty: { cycle: "  " },
  },
] as const;

describe("604a · As ferramentas e suas dicas (critérios 7 e 8)", () => {
  it("listTools: list_items e as 4 ferramentas de gravar, nenhuma outra; nada de purge, anexo ou cópia no nome ou no esquema", async () => {
    const { tools } = await rig.client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "create_item",
      "delete_item",
      "list_items",
      "restore_item",
      "update_item",
    ]);
    for (const t of tools.filter((x) => x.name !== "list_items")) {
      expect(`${t.name} ${JSON.stringify(t.inputSchema)}`, t.name).not.toMatch(/purge|attachment|anexo|backup|cópia/i);
      const kind = ((t.inputSchema.properties ?? {}) as Record<string, { enum?: string[] }>).kind;
      expect(kind?.enum, t.name).toEqual(expect.arrayContaining(["delivery", "feedback", "course", "appraisal"]));
      expect(kind?.enum, t.name).not.toContain("pdi");
    }
  });

  it("Dicas: delete_item e update_item destrutivas, update idempotente, create e restore não; descrições mandam avisar e pedir confirmação", async () => {
    const { tools } = await rig.client.listTools();
    const by = (n: string) => tools.find((t) => t.name === n);
    expect(by("delete_item")?.annotations?.destructiveHint).toBe(true);
    expect(by("update_item")?.annotations).toMatchObject({ destructiveHint: true, idempotentHint: true });
    expect(by("create_item")?.annotations?.destructiveHint).toBe(false);
    expect(by("restore_item")?.annotations?.destructiveHint).toBe(false);
    expect(by("list_items")?.annotations?.readOnlyHint).toBe(true);
    for (const n of ["create_item", "update_item", "delete_item", "restore_item"])
      expect(by(n)?.description, n).toMatch(/diga ao usuário o que vai gravar/i);
    expect(by("delete_item")?.description).toMatch(/peça confirmação/i);
    expect(by("delete_item")?.description).toMatch(/Lixeira/);
  });

  it("Critério 8 · campo de anexo em data é recusado e nada é gravado (a IA não sobe anexos)", async () => {
    const before = p().courses.list().length;
    const r = await call(rig.client, "create_item", {
      kind: "course",
      data: { name: "Com anexo", status: "in_progress", attachment: { name: "x.pdf", content: "JVBERi0=" } },
    });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/attachment/);
    expect(p().courses.list().length).toBe(before);
  });

  it("Critério 8 · tudo é gravado só na pasta de dados e na de cópias: nada em outro lugar", async () => {
    await call(rig.client, "create_item", { kind: "delivery", data: { date: "2026-12-01", title: "A" } });
    const { readdirSync } = await import("node:fs");
    expect(readdirSync(rig.root).sort()).toEqual(["backups", "data"]);
    expect(readdirSync(join(rig.root, "backups"))).toEqual(["ia"]); // a cópia existe: a gravação aconteceu de verdade
  });
});

for (const k of KINDS) {
  describe(`604a · ${k.label} pela IA (critérios 1, 2 e 3)`, () => {
    const created = async () => {
      const r = await call(rig.client, "create_item", { kind: k.kind, data: k.create });
      expect(r.isError, r.text).toBe(false);
      return createdId(r);
    };
    const find = (id: number) => k.list().find((x) => x.id === id);

    it("Criar: o item existe no core com os mesmos campos que a tela grava (e o mesmo tratamento: texto aparado)", async () => {
      const id = await created();
      const item = find(id) as Row;
      for (const [key, value] of Object.entries(k.create)) {
        if (key === "competencies")
          expect([...(item.competencies as string[])].sort()).toEqual([...(value as string[])].sort());
        else expect(item[key], key).toEqual(value);
      }
    });

    it("Editar 1 campo: só ele muda; os outros campos e as ligações ficam iguais; updatedAt anda", async () => {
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
      const after = find(id) as Row;
      for (const key of k.kept) expect(after[key], key).toEqual(before[key]);
    });

    it("Erros (critério 4): dado inválido tem a mesma frase do core, título vazio também, e nada é gravado", async () => {
      const count = k.list().length;
      for (const data of [k.invalid, k.empty]) {
        let expected = "";
        try {
          (p()[COLLECTION[k.kind]] as unknown as { create(i: unknown): unknown }).create(data);
        } catch (error) {
          if (isValidationError(error)) expected = error.message;
        }
        const r = await call(rig.client, "create_item", { kind: k.kind, data });
        expect(r.isError).toBe(true);
        expect(r.text.length).toBeGreaterThan(0);
        expect(expected, "o core deve recusar este dado").not.toBe("");
        expect(r.text).toContain(expected);
        expect(r.text).not.toMatch(/\b(invalid|required|expected)\b/i); // em português
      }
      expect(k.list().length).toBe(count);
    });

    it("Erros: campo desconhecido lista os campos do tipo; id 999, id na Lixeira, id inválido e kind errado não gravam", async () => {
      const id = await created();
      const snapshot = stable(k.list());
      const trashBefore = trash().length;
      const foo = await call(rig.client, "update_item", { kind: k.kind, id, data: { foo: "bar" } });
      expect(foo.isError).toBe(true);
      expect(foo.text).toContain("foo");
      expect(foo.text).toContain(Object.keys(k.create)[0] as string);
      const missing = await call(rig.client, "update_item", { kind: k.kind, id: 999, data: k.edit });
      expect(missing.isError).toBe(true);
      expect(missing.text).toMatch(/Não achei .* 999 \(ou está na Lixeira\)\./);
      for (const tool of ["delete_item", "restore_item"]) {
        const r = await call(rig.client, tool, { kind: k.kind, id: 999 });
        expect(r.isError, tool).toBe(true);
      }
      for (const bad of [0, -1, 1.5, "abc"]) {
        const r = await call(rig.client, "delete_item", { kind: k.kind, id: bad });
        expect(r.isError, String(bad)).toBe(true);
      }
      const wrongKind = await call(rig.client, "create_item", { kind: "inventado", data: k.create });
      expect(wrongKind.isError).toBe(true);
      expect(wrongKind.text).toMatch(/[Tt]ipo|kind/);
      // item na Lixeira: editar, apagar de novo e restaurar o que não está lá dão erro e nada muda
      await call(rig.client, "delete_item", { kind: k.kind, id });
      const trashed = trash().length;
      expect((await call(rig.client, "update_item", { kind: k.kind, id, data: k.edit })).isError).toBe(true);
      expect((await call(rig.client, "delete_item", { kind: k.kind, id })).isError).toBe(true);
      await call(rig.client, "restore_item", { kind: k.kind, id });
      expect((await call(rig.client, "restore_item", { kind: k.kind, id })).isError).toBe(true);
      expect(trashed).toBe(trashBefore + 1);
      expect(stable(k.list())).toBe(snapshot);
    });
  });
}

describe("604a · Ligações só mudam se vierem (critério 2)", () => {
  it("Entrega: sem competencies em data mantém as etiquetas; com a lista, troca; com [], limpa", async () => {
    const id = createdId(
      await call(rig.client, "create_item", {
        kind: "delivery",
        data: { date: "2026-12-01", title: "A", competencies: ["Python", "Go"] },
      }),
    );
    const tags = () =>
      (
        p()
          .deliveries.list()
          .find((d) => d.id === id) as unknown as { competencies: string[] }
      ).competencies;
    await call(rig.client, "update_item", { kind: "delivery", id, data: { title: "B" } });
    expect(tags()).toEqual(["Go", "Python"]);
    await call(rig.client, "update_item", { kind: "delivery", id, data: { competencies: ["Rust"] } });
    expect(tags()).toEqual(["Rust"]);
    await call(rig.client, "update_item", { kind: "delivery", id, data: { competencies: [] } });
    expect(tags()).toEqual([]);
  });

  it("Entrega: editar só o título mantém os 4 campos do Brief (a IA não zera o que não mandou)", async () => {
    const id = createdId(
      await call(rig.client, "create_item", {
        kind: "delivery",
        data: { date: "2026-12-01", title: "A", whatWasDone: "Fiz", howSolved: "Assim" },
      }),
    );
    await call(rig.client, "update_item", { kind: "delivery", id, data: { title: "B" } });
    expect(
      p()
        .deliveries.list()
        .find((d) => d.id === id),
    ).toMatchObject({ whatWasDone: "Fiz", howSolved: "Assim" });
  });

  it("Entrega com Competência na Lixeira: editar pela IA não perde a ligação (restaurar a traz de volta)", async () => {
    const c = p().competencies.create({ name: "Python", type: "technical", currentLevel: 3, targetLevel: 4 });
    const id = createdId(
      await call(rig.client, "create_item", {
        kind: "delivery",
        data: { date: "2026-12-01", title: "A", competencies: ["Python"] },
      }),
    );
    p().competencies.remove(c.id);
    await call(rig.client, "update_item", { kind: "delivery", id, data: { title: "B" } });
    p().trash.restore("competency", c.id);
    expect(
      (
        p()
          .deliveries.list()
          .find((d) => d.id === id) as unknown as { competencies: string[] }
      ).competencies,
    ).toEqual(["Python"]);
  });
});
