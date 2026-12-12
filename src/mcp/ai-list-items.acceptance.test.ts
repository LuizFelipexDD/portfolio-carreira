// Ticket 604a · list_items ganha competency e appraisal, e cada linha começa com #id (critério 6 do ticket). Escrito ANTES do código.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { call, makeRig, type Rig } from "../testing/mcp-writes.ts";

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig("604a-list");
});
afterEach(async () => {
  await rig.close();
});

describe("604a · list_items depois do 604", () => {
  it("lista Competências e Avaliações, cada linha com #id para a IA poder editar", async () => {
    const c = rig.portfolio.competencies.create({ name: "Go", type: "technical", currentLevel: 3, targetLevel: 4 });
    const a = rig.portfolio.appraisals.create({ cycle: "2026.1" });
    const comp = await call(rig.client, "list_items", { kind: "competency" });
    expect(comp.isError, comp.text).toBe(false);
    expect(comp.text).toContain(`#${c.id}`);
    expect(comp.text).toContain("Go");
    const app = await call(rig.client, "list_items", { kind: "appraisal" });
    expect(app.isError, app.text).toBe(false);
    expect(app.text).toContain(`#${a.id}`);
    expect(app.text).toContain("2026.1");
  });

  it("toda linha de item dos tipos de 604a começa com #id; Lixeira continua invisível", async () => {
    const d = rig.portfolio.deliveries.create({ date: "2026-12-01", title: "Visível" });
    const gone = rig.portfolio.deliveries.create({ date: "2026-12-02", title: "Na lixeira" });
    rig.portfolio.deliveries.remove(gone.id);
    const r = await call(rig.client, "list_items", { kind: "delivery" });
    const lines = r.text.split("\n").filter((l) => l.startsWith("- ") || l.startsWith("#"));
    expect(lines.some((l) => l.includes("Visível") && l.trimStart().replace(/^- /, "").startsWith(`#${d.id}`))).toBe(
      true,
    );
    expect(r.text).not.toContain("Na lixeira");
  });

  it("o que a IA grava aparece em list_items na hora, com o #id devolvido por create_item", async () => {
    const created = await call(rig.client, "create_item", {
      kind: "feedback",
      data: { date: "2026-12-01", said: "Ótimo trabalho" },
    });
    expect(created.isError, created.text).toBe(false);
    const item = (created.data.item ?? created.data) as { id: number };
    const r = await call(rig.client, "list_items", { kind: "feedback" });
    expect(r.text).toContain(`#${item.id}`);
  });
});
