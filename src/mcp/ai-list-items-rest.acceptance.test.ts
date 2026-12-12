// Ticket 604b (criterio 6) · A IA lê o nome e o tipo do anexo (Curso e Avaliação) e os ids do PDI, para poder editar.
// Escrito ANTES do código. Nunca expõe nome guardado em disco, caminho ou conteúdo.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PDF, PNG } from "../testing/attachment-fixtures.ts";
import { call, createdId, makeRig, type Rig } from "../testing/mcp-writes.ts";

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig("604b-list");
});
afterEach(async () => {
  await rig.close();
});

type Item = Record<string, unknown> & { id: number; attachment?: { name: string; mime: string; size?: number } | null };
const items = (data: Record<string, unknown>): Item[] => (data.items ?? []) as Item[];

describe("604b · list_items mostra o anexo (nome e tipo) de Curso e Avaliação", () => {
  for (const [kind, make, owner] of [
    ["course", () => rig.portfolio.courses.create({ name: "Curso A", status: "completed" }), "course"],
    [
      "appraisal",
      () =>
        rig.portfolio.appraisals.create({
          cycle: "2026.2",
          grade: "Atende",
          periodStart: "2026-07-01",
          periodEnd: "2026-12-31",
        }),
      "appraisal",
    ],
  ] as const) {
    it(`${kind}: com anexo traz {name, mime} e a linha cita o arquivo e o tipo; sem anexo traz null`, async () => {
      const withFile = make() as { id: number };
      const without = make() as { id: number };
      rig.portfolio.attachments.save(owner, withFile.id, PDF, "certificado.pdf");
      const r = await call(rig.client, "list_items", { kind });
      expect(r.isError, r.text).toBe(false);
      const a = items(r.data).find((x) => x.id === withFile.id);
      const b = items(r.data).find((x) => x.id === without.id);
      expect(a?.attachment).toMatchObject({ name: "certificado.pdf", mime: "application/pdf" });
      expect(b?.attachment ?? null).toBeNull();
      const lineA = r.text
        .split("\n")
        .find((l) => l.includes(`#${withFile.id} `) || l.includes(`#${withFile.id}\u00b7`));
      expect(lineA ?? r.text).toContain("certificado.pdf");
      expect(r.text).toMatch(/PDF|application\/pdf/i);
      const lineB = r.text.split("\n").find((l) => l.startsWith(`- #${without.id}`));
      expect(lineB ?? "").not.toMatch(/anexo|certificado/i);
    });

    it(`${kind}: nada do que fica em disco vaza (nome guardado, caminho, conteúdo)`, async () => {
      const row = make() as { id: number };
      rig.portfolio.attachments.save(owner, row.id, PNG, "foto.png");
      const r = await call(rig.client, "list_items", { kind });
      const blob = `${r.text}\n${JSON.stringify(r.data)}`;
      expect(blob).toContain("foto.png");
      expect(blob).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      expect(blob).not.toMatch(/attachments[\\/]|storedName|storagePath|\.tmp|portfolio-/i);
      expect(blob).not.toContain(PNG.toString("base64").slice(0, 20));
    });

    it(`${kind}: item na Lixeira continua escondido`, async () => {
      const row = make() as { id: number };
      rig.portfolio.attachments.save(owner, row.id, PDF, "x.pdf");
      (rig.portfolio[kind === "course" ? "courses" : "appraisals"] as { remove(id: number): unknown }).remove(row.id);
      const r = await call(rig.client, "list_items", { kind });
      expect(items(r.data).some((x) => x.id === row.id)).toBe(false);
      expect(r.text).not.toContain("x.pdf");
    });
  }

  it("a IA não consegue mandar anexo: `attachment` em create/update é recusado e nada é gravado", async () => {
    for (const kind of ["course", "appraisal"] as const) {
      const data =
        kind === "course"
          ? { name: "C", status: "completed" }
          : { cycle: "2026.2", grade: "Atende", periodStart: "2026-07-01", periodEnd: "2026-12-31" };
      const id = createdId(await call(rig.client, "create_item", { kind, data }));
      const r = await call(rig.client, "update_item", {
        kind,
        id,
        data: { attachment: { name: "a.pdf", mime: "application/pdf", content: "abc" } },
      });
      expect(r.isError, kind).toBe(true);
      expect(r.text, kind).toContain("attachment");
      const listed = await call(rig.client, "list_items", { kind });
      expect(items(listed.data).find((x) => x.id === id)?.attachment ?? null, kind).toBeNull();
    }
  });
});

describe("604b · list_items do PDI mostra o id do Objetivo e de cada Ação (para a IA conseguir editar)", () => {
  it("o texto traz #id no Objetivo e em cada Ação; structuredContent segue com os ids", async () => {
    const goal = rig.portfolio.pdi.goals.create({ term: "short", text: "Liderar time" });
    const act = rig.portfolio.pdi.actions.create({ goalId: goal.id, title: "Mentorar", dueDate: "2027-01-01" });
    const r = await call(rig.client, "list_items", { kind: "pdi" });
    expect(r.isError, r.text).toBe(false);
    const lines = r.text.split("\n");
    expect(lines.find((l) => l.includes("Liderar time"))).toContain(`#${goal.id}`);
    expect(lines.find((l) => l.includes("Mentorar"))).toContain(`#${act.id}`);
    expect(JSON.stringify(r.data)).toContain(`"id":${act.id}`);
    expect(JSON.stringify(r.data)).toContain(`"id":${goal.id}`);
  });

  it("o texto de uma Ação na Lixeira não aparece", async () => {
    const goal = rig.portfolio.pdi.goals.create({ term: "short", text: "G" });
    const act = rig.portfolio.pdi.actions.create({ goalId: goal.id, title: "Some", dueDate: "2027-01-01" });
    rig.portfolio.pdi.actions.remove(act.id);
    const r = await call(rig.client, "list_items", { kind: "pdi" });
    expect(r.text).not.toContain("Some");
  });
});
