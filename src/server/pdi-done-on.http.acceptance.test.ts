// Ticket 802 · Regra 4 pela API: PUT /api/pdi/actions/:id não escreve done_on; só a troca de situação, no core.
// Escrito ANTES do código (momento 1). Contrato em docs/specs/tests/802.md. Dados só em .tmp/ (vitest.config.ts).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { localToday } from "../core/pdi.ts";
import { readRows } from "../testing/v11-database.ts";
import { buildApp } from "./app.ts";

// Momento 1 (802): o código ainda não existe; este arquivo falha pelo motivo certo. O FullStack tira estas 3 linhas ao entregar o código.
expect.fail("802: teste escrito antes do código (momento 1), ainda sem a coluna done_on / a leitura do período");

const PORT = 3802;
const headers = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };
type App = Awaited<ReturnType<typeof buildApp>>;

let root: string;
let dataDir: string;
let app: App;
beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-802-http-"));
  dataDir = join(root, "data");
  app = await buildApp({ dataDir, port: PORT, backupDir: join(root, "backups") });
});
afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true });
});

const send = async (method: "POST" | "PUT", url: string, body: unknown) => {
  const res = await app.inject({ method, url, headers, payload: JSON.stringify(body) });
  return { status: res.statusCode, json: res.json() as Record<string, unknown> & { id: number } };
};
const doneOn = (id: number) =>
  readRows<{ done_on: string | null }>(
    join(dataDir, "portfolio.db"),
    `SELECT done_on FROM pdi_action WHERE id = ${id}`,
  )[0]?.done_on;
async function newAction() {
  const goal = await send("POST", "/api/pdi/goals", { term: "short", text: "Falar melhor" });
  const action = await send("POST", "/api/pdi/actions", { goalId: goal.json.id, title: "Ler", dueDate: "2027-01-30" });
  expect(action.status).toBe(201);
  return action.json.id;
}

describe("802 · Regra 4 pela API", () => {
  it("doneOn sozinho não grava data numa Ação A fazer", async () => {
    const id = await newAction();
    const r = await send("PUT", `/api/pdi/actions/${id}`, { doneOn: "2020-01-01" });
    expect(r.status).toBeLessThan(500);
    expect(doneOn(id)).toBeNull();
  });

  it("status done com doneOn grava o hoje do servidor, e a resposta traz doneOn", async () => {
    const id = await newAction();
    const r = await send("PUT", `/api/pdi/actions/${id}`, { status: "done", doneOn: "2020-01-01" });
    expect(r.status).toBe(200);
    expect(doneOn(id)).toBe(localToday());
    expect(r.json.doneOn).toBe(localToday());
    await send("PUT", `/api/pdi/actions/${id}`, { title: "Ler mais", doneOn: "2020-01-01" });
    expect(doneOn(id)).toBe(localToday());
  });
});
