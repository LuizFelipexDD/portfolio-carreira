// Tickets 701 e 702 · A IA com o título do Feedback, o resultado da Entrega e a recusa do kind outcome.
// Escrito ANTES do código. Costura MCP: Vitest + InMemoryTransport, pasta em .tmp/. Contrato em docs/specs/tests/701.md e 702.md.
// Contrato assumido: Feedback usa `title`; Entrega usa `result` e `metric` (o core e a tela usam resultMetric).
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { call, createdId, makeRig, type Rig } from "../testing/mcp-writes.ts";

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig("m7-writes");
});
afterEach(async () => {
  await rig.close();
});

type Row = Record<string, unknown> & { id: number };
const items = async (kind: string, extra: Record<string, unknown> = {}): Promise<Row[]> =>
  ((await call(rig.client, "list_items", { kind, ...extra })).data.items ?? []) as Row[];
const REFUSAL = "Resultado agora faz parte da Entrega. Use kind delivery com result e metric.";
const rawDb = () => new Database(join(rig.dataDir, "portfolio.db"));

describe("701 · IA e título do Feedback", () => {
  it("Critério 5 · create_item aceita title e a leitura devolve o título", async () => {
    const created = await call(rig.client, "create_item", {
      kind: "feedback",
      data: { date: "2026-12-01", said: "Conduziu bem a retro", title: "  Retro do trimestre  ", type: "praise" },
    });
    expect(created.isError, created.text).toBe(false);
    const id = createdId(created);
    expect(rig.portfolio.feedbacks.list().find((f) => f.id === id)).toMatchObject({ title: "Retro do trimestre" });
    expect((await items("feedback")).find((f) => f.id === id)?.title).toBe("Retro do trimestre");
  });

  it("Critério 5 · update_item troca e apaga o título (null); sem title o título fica", async () => {
    const id = createdId(
      await call(rig.client, "create_item", {
        kind: "feedback",
        data: { date: "2026-12-01", said: "Texto", title: "Primeiro" },
      }),
    );
    const read = async () => (await items("feedback")).find((f) => f.id === id)?.title;
    await call(rig.client, "update_item", { kind: "feedback", id, data: { said: "Texto 2" } });
    expect(await read()).toBe("Primeiro");
    await call(rig.client, "update_item", { kind: "feedback", id, data: { title: "Segundo" } });
    expect(await read()).toBe("Segundo");
    await call(rig.client, "update_item", { kind: "feedback", id, data: { title: null } });
    expect(await read()).toBeNull();
  });

  it("Regra título · 121 letras são recusadas em português e nada é gravado", async () => {
    const r = await call(rig.client, "create_item", {
      kind: "feedback",
      data: { date: "2026-12-01", said: "x", title: "y".repeat(121) },
    });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/120/);
    expect(rig.portfolio.feedbacks.list()).toHaveLength(0);
  });

  it("Regra IA · list_items mostra o título logo depois do tipo, em cada linha do Feedback", async () => {
    await call(rig.client, "create_item", {
      kind: "feedback",
      data: {
        date: "2026-12-01",
        said: "Texto",
        title: "Meu título",
        giver: "Ana",
        context: "informal",
        type: "improvement",
      },
    });
    const row = (await items("feedback"))[0] as Row;
    const keys = Object.keys(row);
    expect(keys.indexOf("title")).toBe(keys.indexOf("type") + 1);
    const text = (await call(rig.client, "list_items", { kind: "feedback" })).text;
    const line = text.split("\n").find((l) => l.includes("Meu título")) ?? "";
    expect(line.indexOf("Meu título")).toBeGreaterThan(-1);
    const typeAt = Math.max(line.indexOf("improvement"), line.indexOf("Ponto de melhoria"));
    expect(typeAt).toBeGreaterThan(-1);
    expect(line.indexOf("Meu título")).toBeGreaterThan(typeAt);
    expect(line.indexOf("Meu título")).toBeLessThan(line.indexOf("Texto"));
  });

  it("Regra IA · A descrição das ferramentas de gravação cita `title` para o Feedback", async () => {
    const { tools } = await rig.client.listTools();
    for (const name of ["create_item", "update_item"]) {
      const tool = tools.find((t) => t.name === name);
      expect(`${tool?.description} ${JSON.stringify(tool?.inputSchema)}`, name).toMatch(/\btitle\b/);
    }
  });
});

describe("702 · IA e o resultado da Entrega", () => {
  it("Critério 5 · create_item de delivery aceita result e metric e list_items devolve os dois", async () => {
    const created = await call(rig.client, "create_item", {
      kind: "delivery",
      data: { date: "2026-12-01", title: "Entrega com resultado", result: "Cortei o tempo de deploy", metric: "-40%" },
    });
    expect(created.isError, created.text).toBe(false);
    const id = createdId(created);
    expect(rig.portfolio.deliveries.list().find((d) => d.id === id)).toMatchObject({
      result: "Cortei o tempo de deploy",
      resultMetric: "-40%",
    });
    expect((await items("delivery")).find((d) => d.id === id)).toMatchObject({
      result: "Cortei o tempo de deploy",
      metric: "-40%",
    });
  });

  it("Critério 5 · update_item troca e apaga result e metric; sem eles, ficam", async () => {
    const id = createdId(
      await call(rig.client, "create_item", {
        kind: "delivery",
        data: { date: "2026-12-01", title: "E", result: "R1", metric: "1" },
      }),
    );
    const read = async () => (await items("delivery")).find((d) => d.id === id) as Row;
    await call(rig.client, "update_item", { kind: "delivery", id, data: { title: "E2" } });
    expect(await read()).toMatchObject({ result: "R1", metric: "1" });
    await call(rig.client, "update_item", { kind: "delivery", id, data: { result: "R2", metric: "2" } });
    expect(await read()).toMatchObject({ result: "R2", metric: "2" });
    await call(rig.client, "update_item", { kind: "delivery", id, data: { result: null, metric: null } });
    expect(await read()).toMatchObject({ result: null, metric: null });
  });

  it("Regra limites · result de 5001 letras é recusado em português e nada é gravado", async () => {
    const r = await call(rig.client, "create_item", {
      kind: "delivery",
      data: { date: "2026-12-01", title: "E", result: "x".repeat(5001) },
    });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/5000/);
    expect(rig.portfolio.deliveries.list()).toHaveLength(0);
  });

  it("Regra recusa · Os 4 pedidos com kind outcome (list, create, update, delete) são recusados com a frase certa e nada muda", async () => {
    const id = createdId(
      await call(rig.client, "create_item", { kind: "delivery", data: { date: "2026-12-01", title: "E" } }),
    );
    const backupsBefore = await import("node:fs").then((fs) => fs.readdirSync(rig.backupDir));
    const before = JSON.stringify(rig.portfolio.deliveries.list());
    const asks: Array<[string, Record<string, unknown>]> = [
      ["list_items", { kind: "outcome" }],
      ["create_item", { kind: "outcome", data: { date: "2026-12-01", description: "x", metric: "1" } }],
      ["update_item", { kind: "outcome", id, data: { description: "y" } }],
      ["delete_item", { kind: "outcome", id }],
    ];
    for (const [tool, args] of asks) {
      const r = await call(rig.client, tool, args);
      expect(r.isError, tool).toBe(true);
      expect(r.text, tool).toContain(REFUSAL);
    }
    expect(JSON.stringify(rig.portfolio.deliveries.list())).toBe(before);
    const db = rawDb();
    try {
      expect(db.prepare("SELECT count(*) AS n FROM outcome").get()).toEqual({ n: 0 });
    } finally {
      db.close();
    }
    expect(await import("node:fs").then((fs) => fs.readdirSync(rig.backupDir))).toEqual(backupsBefore); // recusa não gera cópia
  });

  it("Regra Lixeira · restore_item de outcome continua e funde na Entrega, dizendo em português qual; restaurar de novo não duplica", async () => {
    const delivery = rig.portfolio.deliveries.create({ date: "2026-12-01", title: "Entrega do Resultado" });
    const db = rawDb();
    try {
      db.prepare(
        `INSERT INTO outcome (id, date, description, metric, created_at, updated_at, deleted_at)
         VALUES (1, '2026-11-20', 'Resultado apagado', '12%', '2026-11-20T10:00:00.000Z', '2026-11-20T10:00:00.000Z', '2026-12-10T10:00:00.000Z')`,
      ).run();
      db.prepare("INSERT INTO outcome_delivery (outcome_id, delivery_id) VALUES (1, ?)").run(delivery.id);
    } finally {
      db.close();
    }
    const restored = await call(rig.client, "restore_item", { kind: "outcome", id: 1 });
    expect(restored.isError, restored.text).toBe(false);
    expect(restored.text).toContain("Entrega do Resultado");
    const row = (await items("delivery")).find((d) => d.id === delivery.id) as Row;
    expect(row).toMatchObject({ result: "Resultado apagado", metric: "12%" });
    await call(rig.client, "restore_item", { kind: "outcome", id: 1 });
    expect(((await items("delivery")).find((d) => d.id === delivery.id) as Row).result).toBe("Resultado apagado");
  });
});
