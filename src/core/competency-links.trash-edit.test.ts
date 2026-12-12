// Ticket 601b · D-01 (achado do Revisor): editar um item enquanto a Competência dele está na Lixeira não pode
// apagar a ligação; restaurar a Competência traz a etiqueta de volta (ADR 0008, critério 5).
// Dados só numa pasta temporária (.tmp/ pelo vitest.config.ts).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio, type Portfolio } from "./index.ts";

type Tagged = { id: number; competencies: string[] };
type Api = { create(i: unknown): Tagged; update(id: number, i: unknown): Tagged | null; list(): Tagged[] };
type Action = { id: number; competencyId: number | null; competencyName: string | null };

let dir: string;
let p: Portfolio;
const comps = () =>
  (p as unknown as { competencies: { create(i: unknown): { id: number }; remove(id: number): boolean } }).competencies;
const actions = () =>
  p.pdi.actions as unknown as {
    create(i: unknown): Action;
    update(id: number, i: unknown): Action | null;
  };
const tagsOf = (api: Api, id: number) => api.list().find((x) => x.id === id)?.competencies;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "portfolio-601b-trashedit-"));
  p = openPortfolio({ dataDir: dir });
});
afterEach(() => {
  p.close();
  rmSync(dir, { recursive: true, force: true });
});

const KINDS: { label: string; api: () => Api; input: Record<string, unknown>; edit: Record<string, unknown> }[] = [
  {
    label: "Entrega",
    api: () => p.deliveries as unknown as Api,
    input: { date: "2026-12-01", title: "Fila" },
    edit: { date: "2026-12-01", title: "Fila nova" },
  },
  {
    label: "Curso",
    api: () => (p as unknown as { courses: Api }).courses,
    input: { name: "Curso", status: "in_progress" },
    edit: { name: "Curso 2", status: "in_progress" },
  },
  {
    label: "Feedback",
    api: () => (p as unknown as { feedbacks: Api }).feedbacks,
    input: { date: "2026-12-01", said: "Bom trabalho", kind: "praise" },
    edit: { date: "2026-12-01", said: "Ótimo trabalho", kind: "praise" },
  },
];

describe("601b · D-01 · editar com a Competência na Lixeira não perde a ligação", () => {
  for (const k of KINDS) {
    it(`${k.label} · editar só o título e mandar a lista visível (sem a apagada): restaurar traz a etiqueta de volta`, () => {
      const c = comps().create({ name: "Python", type: "technical", currentLevel: 3, targetLevel: 4 });
      const item = k.api().create({ ...k.input, competencies: ["Python", "Go"] });
      comps().remove(c.id);
      expect(tagsOf(k.api(), item.id)).toEqual(["Go"]);
      k.api().update(item.id, { ...k.edit, competencies: ["Go", "Rust"] }); // a tela só conhece as ativas
      expect(tagsOf(k.api(), item.id)).toEqual(["Go", "Rust"]);
      p.trash.restore("competency", c.id);
      expect(tagsOf(k.api(), item.id)).toEqual(["Go", "Python", "Rust"]);
    });

    it(`${k.label} · editar sem mandar a lista também mantém a ligação com a apagada`, () => {
      const c = comps().create({ name: "Python", type: "technical", currentLevel: 3, targetLevel: 4 });
      const item = k.api().create({ ...k.input, competencies: ["Python"] });
      comps().remove(c.id);
      k.api().update(item.id, k.edit);
      p.trash.restore("competency", c.id);
      expect(tagsOf(k.api(), item.id)).toEqual(["Python"]);
    });
  }

  it("Ação do PDI · editar o título com a Competência na Lixeira: restaurar traz a Competência de volta", () => {
    const c = comps().create({ name: "Python", type: "technical", currentLevel: 3, targetLevel: 4 });
    const goal = p.pdi.goals.create({ term: "short", text: "Falar melhor" });
    const a = actions().create({ goalId: goal.id, title: "Estudar", dueDate: "2027-01-30", competencyId: c.id });
    comps().remove(c.id);
    actions().update(a.id, { title: "Estudar mais" });
    p.trash.restore("competency", c.id);
    const shown = p.pdi
      .get()
      .blocks.flatMap((b) => b.goals ?? [])
      .flatMap((g) => g.actions)
      .find((x) => x.id === a.id) as unknown as Action;
    expect(shown).toMatchObject({ competencyId: c.id, competencyName: "Python" });
  });
});
