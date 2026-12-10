// Ticket 102 · Validação final (Tester): a Ação do PDI na Lixeira do 101, vista pela API.
// - apagar só marca e tira da conta do bloco; a Lixeira mostra o bloco (term); restaurar volta ao mesmo bloco,
//   igual ao que era (prazo e situação); editar ou apagar de novo um item da Lixeira dá 404;
// - purge de 30 dias só depois de uma cópia que deu certo, e o item apagado de vez está nessa cópia;
// - partida que atualiza um banco da versão 1 com itens na Lixeira: sem a cópia de antes, nada migra e nada sai.
// Dados só em pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts). deleted_at é mudado direto no arquivo,
// com o servidor desligado, só para simular o tempo passando.
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { flatBlock, withGoal } from "../testing/pdi-compat.ts";
import { createV1Database, inspect } from "../testing/v1-database.ts";
import { buildApp } from "./app.ts";

const PORT = 3213;
const headers = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };
const NOW = new Date(2026, 11, 9, 13, 5, 7); // hora local: pasta 2026-12-09_130507
const DAY = 24 * 60 * 60 * 1000;
const projectBackups = join(import.meta.dirname, "..", "..", "backups");

type App = Awaited<ReturnType<typeof buildApp>>;
let root: string;
let dataDir: string;
let backupDir: string;
let projectBackupsBefore: string[] | null;
const open: App[] = [];

beforeAll(() => {
  projectBackupsBefore = existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null;
});
afterAll(() => {
  expect(existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null).toEqual(projectBackupsBefore);
});

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-102-tester-trash-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
});

afterEach(async () => {
  for (const app of open.splice(0)) await app.close();
  rmSync(root, { recursive: true, force: true });
});

async function start(options: { backupDir?: string; now?: () => Date } = {}) {
  const app = await buildApp({ dataDir, port: PORT, timeZone: "America/Sao_Paulo", ...options });
  open.push(app);
  return app;
}
async function stop(app: App) {
  open.splice(open.indexOf(app), 1);
  await app.close();
}

const call = async (app: App, method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload: unknown = {}) => {
  // 302: a Ação nasce num Objetivo; o term vira o goalId de um Objetivo daquele prazo.
  if (method === "POST" && url === "/api/pdi/actions")
    payload = await withGoal((o) => app.inject(o), headers, payload as Record<string, unknown>);
  return app.inject({ method, url, headers, ...(method === "GET" ? {} : { payload: JSON.stringify(payload) }) });
};
const json = async (app: App, url: string) => (await call(app, "GET", url)).json();
type Block = {
  term: string;
  total?: number;
  done?: number;
  actions: { id: number; dueDate: string; status: string }[];
};
const block = async (app: App, term: string) =>
  flatBlock((await json(app, "/api/pdi")).blocks.find((b: Block) => b.term === term)) as unknown as Block; // 302

const dbFile = () => join(dataDir, "portfolio.db");
function backdate(table: string, id: number, daysAgo: number) {
  const db = new Database(dbFile());
  db.prepare(`UPDATE ${table} SET deleted_at = ? WHERE id = ?`).run(
    new Date(NOW.getTime() - daysAgo * DAY).toISOString(),
    id,
  );
  db.pragma("wal_checkpoint(TRUNCATE)");
  db.close();
}
function actionRow(file: string, id: number) {
  const db = new Database(file, { readonly: true });
  try {
    return db.prepare("SELECT * FROM pdi_action WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  } finally {
    db.close();
  }
}

describe("102 · Ação do PDI na Lixeira (validação final)", () => {
  for (const term of ["short", "medium", "long"] as const) {
    it(`Bloco ${term} · apagar tira da conta e da lista; restaurar devolve ao mesmo bloco com prazo e situação`, async () => {
      const app = await start();
      const keep = (await call(app, "POST", "/api/pdi/actions", { term, title: "Fica", dueDate: "2027-02-01" })).json();
      const gone = (
        await call(app, "POST", "/api/pdi/actions", { term, title: `Vai e volta ${term}`, dueDate: "2027-03-15" })
      ).json();
      expect((await call(app, "PUT", `/api/pdi/actions/${gone.id}`, { status: "done" })).statusCode).toBe(200);
      const before = await block(app, term);
      expect([before.total, before.done]).toEqual([2, 1]);

      expect((await call(app, "DELETE", `/api/pdi/actions/${gone.id}`)).statusCode).toBe(204);
      const during = await block(app, term);
      expect(during.actions.map((a) => a.id)).toEqual([keep.id]);
      expect([during.total, during.done]).toEqual([1, 0]);
      expect(actionRow(dbFile(), gone.id)?.deleted_at).toEqual(expect.any(String)); // só marcou
      expect(await json(app, "/api/trash")).toEqual([
        { kind: "pdi_action", id: gone.id, title: `Vai e volta ${term}`, deletedAt: expect.any(String), term },
      ]);
      // Na Lixeira, a Ação não se edita nem se apaga de novo.
      expect((await call(app, "PUT", `/api/pdi/actions/${gone.id}`, { title: "Outro" })).statusCode).toBe(404);
      expect((await call(app, "DELETE", `/api/pdi/actions/${gone.id}`)).statusCode).toBe(404);

      expect((await call(app, "POST", `/api/trash/pdi_action/${gone.id}/restore`)).statusCode).toBe(204);
      const after = await block(app, term);
      expect([after.total, after.done]).toEqual([2, 1]);
      expect(after.actions.find((a) => a.id === gone.id)).toMatchObject({ dueDate: "2027-03-15", status: "done" });
      for (const other of ["short", "medium", "long"].filter((t) => t !== term))
        expect((await block(app, other)).actions).toEqual([]);
      expect(await json(app, "/api/trash")).toEqual([]);
    });
  }

  it("Purge · sem cópia nesta partida (a cópia falha), a Ação com 40 dias na Lixeira não sai", async () => {
    const first = await start();
    const { id } = (
      await call(first, "POST", "/api/pdi/actions", { term: "medium", title: "Antiga", dueDate: "2027-06-01" })
    ).json();
    await call(first, "DELETE", `/api/pdi/actions/${id}`);
    await stop(first);
    backdate("pdi_action", id, 40);
    const blocked = join(root, "um-arquivo");
    writeFileSync(blocked, "não é pasta");

    const app = await start({ backupDir: blocked, now: () => NOW });

    expect((await json(app, "/api/trash")).map((i: { id: number }) => i.id)).toEqual([id]);
    expect(actionRow(dbFile(), id)).toBeDefined();
  });

  it("Purge · com a cópia desta partida, a Ação com 40 dias sai do banco e fica dentro da cópia", async () => {
    const first = await start();
    const { id } = (
      await call(first, "POST", "/api/pdi/actions", { term: "long", title: "Antiga com cópia", dueDate: "2027-06-01" })
    ).json();
    await call(first, "DELETE", `/api/pdi/actions/${id}`);
    await stop(first);
    backdate("pdi_action", id, 40);

    const app = await start({ backupDir, now: () => NOW });

    expect(await json(app, "/api/trash")).toEqual([]);
    expect(actionRow(dbFile(), id)).toBeUndefined();
    expect(readdirSync(backupDir)).toEqual(["2026-12-09_130507"]);
    expect(actionRow(join(backupDir, "2026-12-09_130507", "portfolio.db"), id)).toMatchObject({
      title: "Antiga com cópia",
    });
  });

  it("Migração · banco da versão 1 com Entrega há 40 dias na Lixeira: se a cópia de antes falha, nada migra e nada sai", async () => {
    const file = createV1Database(dataDir);
    const db = new Database(file);
    db.prepare("UPDATE delivery SET deleted_at = ? WHERE id = 3").run(new Date(NOW.getTime() - 40 * DAY).toISOString());
    db.pragma("wal_checkpoint(TRUNCATE)");
    db.close();
    const before = inspect(file);
    const blocked = join(root, "um-arquivo");
    writeFileSync(blocked, "não é pasta");

    await expect(buildApp({ dataDir, port: PORT, backupDir: blocked, now: () => NOW })).rejects.toThrow();

    expect(inspect(file)).toEqual(before);
    expect(before.userVersion).toBe(1);
    expect(before.deliveries.map((d) => (d as { id: number }).id)).toEqual([1, 2, 3]);
  });
});
