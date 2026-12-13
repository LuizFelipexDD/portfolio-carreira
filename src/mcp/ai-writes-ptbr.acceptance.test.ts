// Ticket 604b · Sugestões do Reviewer (docs/reviews/604a.md): `data` ausente ou que não é objeto, e erro que não é do core.
// Escrito ANTES do código. A IA lê as mensagens: têm de ser em português e sem detalhe interno.

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { call, makeRig, type Rig } from "../testing/mcp-writes.ts";
import { createMcpServer } from "./server.ts";

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig("604b-ptbr");
});
afterEach(async () => {
  await rig.close();
});

const ENGLISH = /\b(invalid|expected|required|record|input|object)\b/i;

describe("604b · `data` ausente ou que não é objeto (Reviewer 604a, sugestão 1)", () => {
  const BAD: Array<[string, unknown]> = [
    ["ausente", undefined],
    ["null", null],
    ["texto", "Liderança"],
    ["lista", [1, 2]],
    ["número", 7],
  ];

  for (const kind of ["delivery", "course", "competency", "pdi_goal"] /* 702: outcome saiu (agora é recusado) */) {
    it(`create_item ${kind}: erro em português que cita "data" e diz que é um objeto; nada é gravado`, async () => {
      for (const [label, value] of BAD) {
        const args: Record<string, unknown> = { kind };
        if (value !== undefined) args.data = value;
        const r = await call(rig.client, "create_item", args);
        expect(r.isError, label).toBe(true);
        expect(r.text, label).toMatch(/data/);
        expect(r.text, label).toMatch(/objeto/i);
        expect(r.text, label).not.toMatch(ENGLISH);
      }
      expect(rig.portfolio.deliveries.list()).toHaveLength(0);
      expect(rig.portfolio.courses.list()).toHaveLength(0);
      expect(rig.portfolio.competencies.list()).toHaveLength(0);
      expect(rig.portfolio.pdi.get().blocks.flatMap((b) => b.goals)).toHaveLength(0);
    });
  }

  it("update_item: erro em português e o item fica como estava", async () => {
    const d = rig.portfolio.deliveries.create({ date: "2026-12-01", title: "Antes" });
    for (const [label, value] of BAD) {
      const args: Record<string, unknown> = { kind: "delivery", id: d.id };
      if (value !== undefined) args.data = value;
      const r = await call(rig.client, "update_item", args);
      expect(r.isError, label).toBe(true);
      expect(r.text, label).toMatch(/data/);
      expect(r.text, label).toMatch(/objeto/i);
      expect(r.text, label).not.toMatch(ENGLISH);
    }
    expect(rig.portfolio.deliveries.list()[0]).toMatchObject({ title: "Antes" });
  });
});

describe("604b · Erro que não é do core (Reviewer 604a, sugestão 4)", () => {
  it("falha inesperada vira erro curto em português, sem detalhe do banco, e a IA não fica sem resposta", async () => {
    const boom = new Error("SQLITE_ERROR: no such table: course (C:\\segredo\\banco.db)");
    const broken = {
      ...rig.portfolio,
      courses: {
        ...rig.portfolio.courses,
        create: () => {
          throw boom;
        },
      },
    } as typeof rig.portfolio;
    const server = createMcpServer({
      portfolio: broken,
      backupDir: rig.backupDir,
      now: () => new Date(rig.clock.now),
    } as Parameters<typeof createMcpServer>[0]);
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await server.connect(st);
    const c = new Client({ name: "tester-604b", version: "0.0.0" });
    await c.connect(ct);
    try {
      const r = await call(c, "create_item", { kind: "course", data: { name: "R", status: "in_progress" } });
      expect(r.isError).toBe(true);
      expect(r.text.length).toBeGreaterThan(10);
      expect(r.text).toMatch(/não consegui|não foi possível|tente|erro/i);
      expect(r.text).not.toMatch(/sqlite|no such table|segredo|banco\.db|Error:|at .*\.ts/i);
      expect(r.text).not.toMatch(ENGLISH);
      // a conexão segue viva para a próxima chamada
      expect((await call(c, "list_items", { kind: "delivery" })).isError).toBe(false);
    } finally {
      await c.close();
      await server.close();
    }
  });
});
