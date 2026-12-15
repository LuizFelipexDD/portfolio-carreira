// Ticket 302 · Tentativas do Tester de quebrar além dos 41: v5 com muitas Ações (Lixeira incluída) migrando para 6
// com as linhas antigas idênticas, e Objetivo apagado com Ação apagada antes (datas diferentes) e restaurar.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createDatabaseAtVersion } from "../testing/old-database.ts";
import { buildApp } from "./app.ts";

const PORT = 3265;
const headers = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-302-tester-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const TERMS = ["short", "medium", "long"] as const;
const rows = (file: string) => {
  const db = new Database(file, { readonly: true });
  try {
    return {
      actions: db.prepare("SELECT * FROM pdi_action ORDER BY id").all() as Record<string, unknown>[],
      pdi: db.prepare("SELECT * FROM pdi").all(),
      goals: db.prepare("SELECT * FROM pdi_goal ORDER BY id").all() as Record<string, unknown>[],
    };
  } finally {
    db.close();
  }
};

it("302 Tester · v5 com 90 Ações (30 na Lixeira) migra para 6 com as linhas antigas idênticas e todas com Objetivo", async () => {
  const dataDir = join(root, "data");
  const file = createDatabaseAtVersion(dataDir, 5, { pdi: "plain" });
  const db = new Database(file);
  const ins = db.prepare(
    `INSERT INTO pdi_action (pdi_id, term, title, due_date, status, created_at, updated_at, deleted_at)
     VALUES (1, ?, ?, ?, ?, '2026-10-01T10:00:00.000Z', '2026-10-02T10:00:00.000Z', ?)`,
  );
  for (let i = 0; i < 90; i++) {
    ins.run(
      TERMS[i % 3],
      `Ação ${i} · "aspas" e 'apóstrofo' ${"x".repeat(i)}`,
      i % 7 === 0 ? null : `2027-0${(i % 9) + 1}-1${i % 9}`,
      ["todo", "doing", "done"][i % 3],
      i % 3 === 2 ? `2026-12-0${(i % 9) + 1}T08:00:00.000Z` : null,
    );
  }
  db.close();
  const old = new Database(file, { readonly: true });
  const oldActions = old.prepare("SELECT * FROM pdi_action ORDER BY id").all() as Record<string, unknown>[];
  const oldPdi = old.prepare("SELECT * FROM pdi").all();
  old.close();

  await (await buildApp({ dataDir, port: PORT, backupDir: join(root, "backups") })).close();

  const after = rows(file);
  expect(after.pdi).toEqual(oldPdi);
  // 802: a 0012 acrescenta done_on (NULL nas linhas antigas); o resto da linha tem de ficar igual.
  expect(after.actions.map(({ goal_id: _g, done_on: _d, ...rest }) => rest)).toEqual(oldActions);
  expect(after.actions.every((a) => typeof a.goal_id === "number")).toBe(true);
  for (const a of after.actions) {
    expect(after.goals.find((g) => g.id === a.goal_id)?.term).toBe(a.term);
  }
  expect(after.actions.filter((a) => a.deleted_at !== null)).toHaveLength(
    oldActions.filter((a) => a.deleted_at).length,
  );
});

it("302 Tester · Ação apagada antes do Objetivo fica na Lixeira ao restaurar o Objetivo; a levada junto volta", async () => {
  const app = await buildApp({ dataDir: join(root, "data"), port: PORT });
  const send = (method: "GET" | "POST" | "DELETE", url: string, body?: unknown) =>
    app.inject({ method, url, headers, ...(method === "GET" ? {} : { payload: JSON.stringify(body ?? {}) }) });
  try {
    const g = (await send("POST", "/api/pdi/goals", { term: "short", text: "Comunicar" })).json() as { id: number };
    const mk = async (title: string) =>
      (
        (await send("POST", "/api/pdi/actions", { goalId: g.id, title, dueDate: "2027-01-10" })).json() as {
          id: number;
        }
      ).id;
    const early = await mk("Apagada antes");
    const along = await mk("Levada junto");
    expect((await send("DELETE", `/api/pdi/actions/${early}`)).statusCode).toBeLessThan(300);
    await new Promise((r) => setTimeout(r, 15)); // outra data de apagamento
    expect((await send("DELETE", `/api/pdi/goals/${g.id}`)).statusCode).toBeLessThan(300);

    // Ação cujo Objetivo está na Lixeira não volta sozinha.
    expect((await send("POST", `/api/trash/pdi_action/${along}/restore`)).statusCode).toBe(409);
    expect((await send("POST", `/api/trash/pdi_goal/${g.id}/restore`)).statusCode).toBe(204);

    const pdi = (await send("GET", "/api/pdi")).json() as {
      blocks: { term: string; goals: { id: number; actions: { title: string }[] }[] }[];
    };
    const titles = pdi.blocks.flatMap((b) => b.goals.flatMap((x) => x.actions.map((a) => a.title)));
    expect(titles).toEqual(["Levada junto"]);
    const trash = (await send("GET", "/api/trash")).json() as { title: string }[];
    expect(trash.map((t) => t.title)).toEqual(["Apagada antes"]);
    expect((await send("POST", `/api/trash/pdi_action/${early}/restore`)).statusCode).toBe(204);
  } finally {
    await app.close();
  }
});
