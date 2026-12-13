// Integração 101 + 102 (Fullstack): a Ação do PDI na Lixeira e o purge na partida que atualiza o banco.
// Tudo numa pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts).
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LATEST_SCHEMA_VERSION, legacyRows } from "../testing/old-database.ts";

/** M7: compara as Entregas sem as colunas que a 0011 acrescenta (result e result_metric). */
const legacy = (rows: unknown[]) => legacyRows({ delivery: rows }).delivery;

import { flatBlock, withGoal } from "../testing/pdi-compat.ts";
import { createV1Database, inspect, V1_DELIVERIES } from "../testing/v1-database.ts";
import { buildApp } from "./app.ts";

const PORT = 3212;
const headers = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };
const NOW = new Date(2026, 11, 9, 13, 5, 7);
const DAY = 24 * 60 * 60 * 1000;

type App = Awaited<ReturnType<typeof buildApp>>;
let root: string;
let dataDir: string;
let backupDir: string;
const open: App[] = [];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-102-trash-"));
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

const send = async (app: App, method: "POST" | "DELETE", url: string, payload: unknown = {}) => {
  // 302: a Ação nasce num Objetivo; o term vira o goalId de um Objetivo daquele prazo.
  if (method === "POST" && url === "/api/pdi/actions")
    payload = await withGoal((o) => app.inject(o), headers, payload as Record<string, unknown>);
  return app.inject({ method, url, headers, payload: JSON.stringify(payload) });
};
const getJson = async (app: App, url: string) => (await app.inject({ method: "GET", url, headers })).json();
const shortBlock = async (app: App) =>
  flatBlock((await getJson(app, "/api/pdi")).blocks.find((b: { term: string }) => b.term === "short")); // 302

/** Muda deleted_at direto no arquivo, com o servidor desligado: simula um item apagado há muitos dias. */
function setDeletedAt(table: string, id: number, iso: string) {
  const db = new Database(join(dataDir, "portfolio.db"));
  db.prepare(`UPDATE ${table} SET deleted_at = ? WHERE id = ?`).run(iso, id);
  db.close();
}

describe("Ação do PDI na Lixeira", () => {
  it("Apagar só marca: a Ação vai para a Lixeira com o bloco, e restaurar a devolve ao bloco e à barra", async () => {
    const app = await start();
    const action = (
      await send(app, "POST", "/api/pdi/actions", { term: "short", title: "Curso de oratória", dueDate: "2027-01-10" })
    ).json();
    const delivery = (await send(app, "POST", "/api/deliveries", { date: "2026-12-09", title: "Deploy" })).json();
    expect((await send(app, "DELETE", `/api/deliveries/${delivery.id}`)).statusCode).toBe(204);
    expect((await send(app, "DELETE", `/api/pdi/actions/${action.id}`)).statusCode).toBe(204);

    expect((await shortBlock(app)).actions).toEqual([]);
    const trash = await getJson(app, "/api/trash");
    expect(trash).toEqual([
      { kind: "pdi_action", id: action.id, title: "Curso de oratória", deletedAt: expect.any(String), term: "short" },
      { kind: "delivery", id: delivery.id, title: "Deploy", deletedAt: expect.any(String) },
    ]);
    expect(trash[1]).not.toHaveProperty("term");

    expect((await send(app, "POST", `/api/trash/pdi_action/${action.id}/restore`)).statusCode).toBe(204);
    const block = await shortBlock(app);
    expect(block.actions.map((a: { id: number }) => a.id)).toEqual([action.id]);
    expect(block.total).toBe(1);
    expect(await getJson(app, "/api/trash")).toEqual([expect.objectContaining({ kind: "delivery" })]);
    // De novo: já não está na Lixeira.
    expect((await send(app, "POST", `/api/trash/pdi_action/${action.id}/restore`)).statusCode).toBe(404);
  });

  it("O purge da partida tira de vez a Ação com 30 dias na Lixeira e deixa a de 29 dias", async () => {
    const first = await start();
    const make = async (title: string) => {
      const { id } = (
        await send(first, "POST", "/api/pdi/actions", { term: "long", title, dueDate: "2027-06-01" })
      ).json();
      await send(first, "DELETE", `/api/pdi/actions/${id}`);
      return id as number;
    };
    const old = await make("Antiga");
    const recent = await make("Recente");
    await stop(first);
    setDeletedAt("pdi_action", old, new Date(NOW.getTime() - 30 * DAY).toISOString());
    setDeletedAt("pdi_action", recent, new Date(NOW.getTime() - 29 * DAY).toISOString());

    const app = await start({ backupDir, now: () => NOW });

    expect((await getJson(app, "/api/trash")).map((item: { id: number }) => item.id)).toEqual([recent]);
  });
});

describe("Partida que atualiza o banco (sugestão 2 do Reviewer no 102)", () => {
  it("A cópia de antes da migração libera o purge: a Entrega antiga sai do banco e fica só na cópia", async () => {
    const file = createV1Database(dataDir);
    const fortyDaysAgo = new Date(NOW.getTime() - 40 * DAY).toISOString();
    const db = new Database(file);
    db.prepare(
      `INSERT INTO delivery (id, date, title, created_at, updated_at, deleted_at)
       VALUES (4, '2026-09-01', 'Apagada há 40 dias', '2026-09-01T12:00:00.000Z', ?, ?)`,
    ).run(fortyDaysAgo, fortyDaysAgo);
    db.pragma("wal_checkpoint(TRUNCATE)");
    db.close();

    await stop(await start({ backupDir, now: () => NOW }));

    // Uma cópia só (a de antes da migração), com a Entrega antiga dentro.
    const copies = existsSync(backupDir) ? readdirSync(backupDir) : [];
    expect(copies).toEqual(["2026-12-09_130507"]);
    const inCopy = inspect(join(backupDir, "2026-12-09_130507", "portfolio.db"));
    expect(inCopy.userVersion).toBe(1);
    expect(inCopy.deliveries.map((d) => (d as { id: number }).id)).toEqual([1, 2, 3, 4]);
    // No banco migrado ela saiu; a de 19 dias (id 3) continua na Lixeira.
    const after = inspect(file);
    expect(after.userVersion).toBe(LATEST_SCHEMA_VERSION); // 302: versão mais nova
    expect(legacy(after.deliveries)).toEqual(V1_DELIVERIES);
  });
});
