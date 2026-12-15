// Ticket 802 · Regras 3 e 4: só o core grava a data em que a Ação foi feita (pdi_action.done_on), com o today() do core.
// Escrito ANTES do código (momento 1). Contrato em docs/specs/tests/802.md: coluna done_on (AAAA-MM-DD ou NULL) e
// PdiAction.doneOn (string | null) na leitura. Dados só em .tmp/ (vitest.config.ts).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrate, openDatabase } from "./db.ts";
import { createPdi, type PdiApi } from "./pdi.ts";
import { createTrash } from "./trash.ts";

// Momento 1 (802): o código ainda não existe; este arquivo falha pelo motivo certo. O FullStack tira estas 3 linhas ao entregar o código.
expect.fail("802: teste escrito antes do código (momento 1), ainda sem a coluna done_on / a leitura do período");

let root: string;
let db: Database.Database;
let pdi: PdiApi;
let day: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-802-core-"));
  db = openDatabase(join(root, "data"));
  migrate(db);
  day = "2026-12-10";
  pdi = createPdi(db, { today: () => day });
});
afterEach(() => {
  db.close();
  rmSync(root, { recursive: true, force: true });
});

const doneOn = (id: number) =>
  (db.prepare("SELECT done_on FROM pdi_action WHERE id = ?").get(id) as { done_on: string | null } | undefined)
    ?.done_on;
/** Leitura de PdiAction.doneOn sem depender do tipo novo (o tsc fica verde antes do código). */
const doneOnOf = (action: unknown) => (action as { doneOn?: unknown } | null | undefined)?.doneOn;
const newAction = (title = "Ler sobre SRE") => {
  const goal = pdi.goals.create({ term: "short", text: "Liderar um projeto" });
  return pdi.actions.create({ goalId: goal.id, title, dueDate: "2027-01-31" }).id;
};

describe("802 · Regra 3: as transições gravam a data só pelo core", () => {
  it("Ação nova nasce sem data", () => {
    const id = newAction();
    expect(doneOn(id)).toBeNull();
    expect(doneOnOf(pdi.actions.get(id))).toBeNull();
  });

  it("A fazer → Feita grava o dia de hoje do core (AAAA-MM-DD) e a leitura devolve doneOn", () => {
    const id = newAction();
    const updated = pdi.actions.update(id, { status: "done" });
    expect(doneOn(id)).toBe("2026-12-10");
    expect(doneOnOf(updated)).toBe("2026-12-10");
    expect(doneOnOf(pdi.actions.get(id))).toBe("2026-12-10");
  });

  it("Em andamento → Feita também grava o dia de hoje", () => {
    const id = newAction();
    pdi.actions.update(id, { status: "doing" });
    expect(doneOn(id)).toBeNull();
    day = "2026-12-11";
    pdi.actions.update(id, { status: "done" });
    expect(doneOn(id)).toBe("2026-12-11");
  });

  it("Feita → A fazer e Feita → Em andamento limpam a data (NULL)", () => {
    const a = newAction("A");
    const b = newAction("B");
    pdi.actions.update(a, { status: "done" });
    pdi.actions.update(b, { status: "done" });
    pdi.actions.update(a, { status: "todo" });
    pdi.actions.update(b, { status: "doing" });
    expect(doneOn(a)).toBeNull();
    expect(doneOn(b)).toBeNull();
    expect(doneOnOf(pdi.actions.get(a))).toBeNull();
  });

  it("Desmarcar e marcar de novo vale a data nova", () => {
    const id = newAction();
    pdi.actions.update(id, { status: "done" });
    pdi.actions.update(id, { status: "todo" });
    day = "2026-12-20";
    pdi.actions.update(id, { status: "done" });
    expect(doneOn(id)).toBe("2026-12-20");
  });

  it("Continuou Feita: mandar status done de novo, mudar título, prazo ou Competência mantém a data", () => {
    const id = newAction();
    pdi.actions.update(id, { status: "done" });
    day = "2026-12-15";
    pdi.actions.update(id, { status: "done" });
    pdi.actions.update(id, { title: "Ler o livro de SRE" });
    pdi.actions.update(id, { dueDate: "2027-02-28" });
    pdi.actions.update(id, { competencyId: null });
    expect(doneOn(id)).toBe("2026-12-10");
  });

  it("Regra 2 · Ação Feita sem data (de antes da atualização) continua sem data ao editar ou ao mandar done de novo", () => {
    const id = newAction();
    pdi.actions.update(id, { status: "done" });
    db.prepare("UPDATE pdi_action SET done_on = NULL WHERE id = ?").run(id); // como fica depois da migração
    pdi.actions.update(id, { title: "Outro título" });
    pdi.actions.update(id, { status: "done" });
    expect(doneOn(id)).toBeNull();
    expect(pdi.actions.get(id)).toMatchObject({ status: "done", doneOn: null });
  });

  it("Apagar e restaurar da Lixeira não mexem na data", () => {
    const id = newAction();
    pdi.actions.update(id, { status: "done" });
    expect(pdi.actions.remove(id)).toBe(true);
    expect(doneOn(id)).toBe("2026-12-10");
    day = "2026-12-30";
    expect(createTrash(db).restore("pdi_action", id)).toBe(true);
    expect(doneOn(id)).toBe("2026-12-10");
  });
});

describe("802 · Regra 4: ninguém escreve a data direto", () => {
  it("doneOn no editar é ignorado: Ação A fazer continua sem data", () => {
    const id = newAction();
    pdi.actions.update(id, { doneOn: "2020-01-01" });
    expect(doneOn(id)).toBeNull();
  });

  it("doneOn junto com status done não escolhe a data: vale o hoje do core", () => {
    const id = newAction();
    pdi.actions.update(id, { status: "done", doneOn: "2020-01-01" });
    expect(doneOn(id)).toBe("2026-12-10");
    pdi.actions.update(id, { doneOn: "2020-01-01", title: "Novo" });
    expect(doneOn(id)).toBe("2026-12-10");
  });

  it("doneOn no criar é ignorado", () => {
    const goal = pdi.goals.create({ term: "short", text: "G" });
    const { id } = pdi.actions.create({ goalId: goal.id, title: "T", dueDate: "2027-01-31", doneOn: "2020-01-01" });
    expect(doneOn(id)).toBeNull();
  });
});
