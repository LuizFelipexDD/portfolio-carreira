// Correção do 604b (Reviewer, sugestões 1 e 2): erro do banco na leitura antes de gravar e prazo do Objetivo.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { call, makeRig, type Rig } from "../testing/mcp-writes.ts";

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig("604b-fix");
});
afterEach(async () => {
  await rig.close();
});

describe("604b fix", () => {
  it("banco fechado na leitura antes de gravar: frase curta em português, sem detalhe interno", async () => {
    const d = rig.portfolio.deliveries.create({ date: "2026-12-01", title: "A" });
    rig.portfolio.close();
    for (const [tool, args] of [
      ["update_item", { kind: "delivery", id: d.id, data: { title: "B" } }],
      ["delete_item", { kind: "delivery", id: d.id }],
      ["restore_item", { kind: "delivery", id: d.id }],
    ] as const) {
      const r = await call(rig.client, tool, args);
      expect(r.isError, tool).toBe(true);
      expect(r.text, tool).toMatch(/Não consegui concluir/);
      expect(r.text, tool).not.toMatch(/database|connection|not open|Error:/i);
    }
  });

  it("editar o prazo de um Objetivo é recusado com frase clara e nada muda", async () => {
    const g = rig.portfolio.pdi.goals.create({ term: "long", text: "Longo" });
    const r = await call(rig.client, "update_item", { kind: "pdi_goal", id: g.id, data: { term: "short", text: "X" } });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("O prazo de um Objetivo não muda");
    expect(rig.portfolio.pdi.goals.get(g.id)).toMatchObject({ term: "long", text: "Longo" });
    const same = await call(rig.client, "update_item", {
      kind: "pdi_goal",
      id: g.id,
      data: { term: "long", text: "Y" },
    });
    expect(same.isError, same.text).toBe(false);
  });
});
