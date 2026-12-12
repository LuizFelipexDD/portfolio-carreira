// 601b · D-01 na Ação do PDI pelo caminho da tela: o formulário manda competencyId null quando a ligada está na Lixeira.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio, type Portfolio } from "./index.ts";

let dir: string;
let p: Portfolio;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "portfolio-601b-action-"));
  p = openPortfolio({ dataDir: dir });
});
afterEach(() => {
  p.close();
  rmSync(dir, { recursive: true, force: true });
});

const shownAction = (id: number) =>
  p.pdi
    .get()
    .blocks.flatMap((b) => b.goals ?? [])
    .flatMap((g) => g.actions)
    .find((x) => x.id === id);

function setup() {
  const c = p.competencies.create({ name: "Python", type: "technical", currentLevel: 3, targetLevel: 4 });
  const goal = p.pdi.goals.create({ term: "short", text: "Falar melhor" });
  const a = p.pdi.actions.create({ goalId: goal.id, title: "Estudar", dueDate: "2027-01-30", competencyId: c.id });
  p.competencies.remove(c.id);
  return { c, a };
}

describe("601b · D-01 · Ação editada pela tela com a Competência na Lixeira", () => {
  it("salvar com Nenhuma (o que a tela mostra) mantém a ligação guardada para o restaurar", () => {
    const { c, a } = setup();
    p.pdi.actions.update(a.id, { title: "Estudar mais", dueDate: "2027-01-30", competencyId: null });
    p.trash.restore("competency", c.id);
    expect(shownAction(a.id)).toMatchObject({ competencyId: c.id, competencyName: "Python" });
  });

  it("escolher outra Competência troca a ligação, e restaurar a antiga não a traz de volta", () => {
    const { c, a } = setup();
    const go = p.competencies.create({ name: "Go", type: "technical", currentLevel: 1, targetLevel: 2 });
    p.pdi.actions.update(a.id, { competencyId: go.id });
    p.trash.restore("competency", c.id);
    expect(shownAction(a.id)).toMatchObject({ competencyId: go.id, competencyName: "Go" });
  });
});
