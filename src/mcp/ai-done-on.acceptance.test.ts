// Ticket 802 · Regras 4 e 5: a IA marca a Ação como Feita pelo mesmo core (mesma data) e não escreve doneOn.
// Escrito ANTES do código (momento 1). Costura MCP: Vitest + InMemoryTransport, pasta em .tmp/. Contrato em docs/specs/tests/802.md.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { localToday } from "../core/pdi.ts";
import { call, makeRig, type Rig } from "../testing/mcp-writes.ts";
import { readRows } from "../testing/v11-database.ts";

// Momento 1 (802): o código ainda não existe; este arquivo falha pelo motivo certo. O FullStack tira estas 3 linhas ao entregar o código.
expect.fail("802: teste escrito antes do código (momento 1), ainda sem a coluna done_on / a leitura do período");

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig("802-ai");
});
afterEach(async () => {
  await rig.close();
});

const doneOnIn = (file: string, id: number) =>
  readRows<{ done_on: string | null }>(file, `SELECT done_on FROM pdi_action WHERE id = ${id}`)[0]?.done_on;
const doneOn = (id: number) => doneOnIn(join(rig.dataDir, "portfolio.db"), id);
const newAction = () => {
  const goal = rig.portfolio.pdi.goals.create({ term: "short", text: "Liderar um projeto" });
  return rig.portfolio.pdi.actions.create({ goalId: goal.id, title: "Ler sobre SRE", dueDate: "2027-01-31" }).id;
};
const iaDir = () => join(rig.backupDir, "ia");

describe("802 · IA pelo mesmo core", () => {
  it("Regra 5 · update_item com status done grava o hoje do core, depois da cópia própria da IA (que fica sem a data)", async () => {
    const id = newAction();
    const r = await call(rig.client, "update_item", { kind: "pdi_action", id, data: { status: "done" } });
    expect(r.isError, r.text).toBe(false);
    expect(doneOn(id)).toBe(localToday());
    expect(rig.portfolio.pdi.actions.get(id)).toMatchObject({ status: "done", doneOn: localToday() });
    const folders = existsSync(iaDir()) ? readdirSync(iaDir()) : [];
    expect(folders).toHaveLength(1);
    expect(doneOnIn(join(iaDir(), folders[0] as string, "portfolio.db"), id)).toBeNull();
  });

  it("Regra 5 · update_item de done para todo limpa a data", async () => {
    const id = newAction();
    await call(rig.client, "update_item", { kind: "pdi_action", id, data: { status: "done" } });
    await call(rig.client, "update_item", { kind: "pdi_action", id, data: { status: "todo" } });
    expect(doneOn(id)).toBeNull();
  });

  it("Regra 4 · doneOn não é campo da IA: recusado em português e nada muda", async () => {
    const id = newAction();
    const r = await call(rig.client, "update_item", {
      kind: "pdi_action",
      id,
      data: { status: "done", doneOn: "2020-01-01" },
    });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/Campo desconhecido/);
    expect(r.text).toMatch(/doneOn/);
    expect(rig.portfolio.pdi.actions.get(id)?.status).toBe("todo");
    expect(doneOn(id)).toBeNull();
  });
});
