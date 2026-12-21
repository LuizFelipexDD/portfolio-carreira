// Ticket 302 · Reconferência 1 do D-01 (Tester): tentativas de quebrar o reparo ao abrir o banco.
// v5 → 6 pelo servidor; depois o código do PDI do fim do M2 (83650a2, tirado do git para .tmp/) grava Ações sem
// goal_id; a imagem do M3 abre de novo. Também órfãs em vários prazos (com Objetivo, só com Objetivo na Lixeira,
// sem Objetivo, Ação na Lixeira) e reabrir 3 vezes com as linhas idênticas campo a campo.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import Database from "better-sqlite3";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createDatabaseAtVersion } from "../testing/old-database.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { buildApp } from "./app.ts";

setSlowIoTimeout();

const PORT = 3266;
const REPO = join(import.meta.dirname, "..", "..");
const headers = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };
const NO_GOAL = "Sem objetivo definido";
const T0 = "2026-11-01T10:00:00.000Z";
const DEL = "2026-12-01T12:00:00.000Z";

let root: string;
let dataDir: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-302-repair-tester-"));
  dataDir = join(root, "data");
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

const file = () => join(dataDir, "portfolio.db");
const snapshot = () => {
  const db = new Database(file(), { readonly: true });
  try {
    return {
      goals: db.prepare("SELECT * FROM pdi_goal ORDER BY id").all() as Record<string, unknown>[],
      actions: db.prepare("SELECT * FROM pdi_action ORDER BY id").all() as Record<string, unknown>[],
      pdi: db.prepare("SELECT * FROM pdi").all(),
    };
  } finally {
    db.close();
  }
};
async function withApp<T>(
  fn: (
    send: (m: "GET" | "POST" | "DELETE", url: string, body?: unknown) => Promise<{ status: number; body: unknown }>,
  ) => Promise<T>,
) {
  const app = await buildApp({ dataDir, port: PORT, backupDir: join(root, "backups"), timeZone: "America/Sao_Paulo" });
  try {
    return await fn(async (method, url, body) => {
      const res = await app.inject({
        method,
        url,
        headers,
        ...(method === "GET" ? {} : { payload: JSON.stringify(body ?? {}) }),
      });
      return { status: res.statusCode, body: res.body ? res.json() : null };
    });
  } finally {
    await app.close();
  }
}

it("302 Tester · v5 migra, o PDI do M2 (83650a2) grava Ações, o M3 reabre: Ações no PDI, nas barras e no Painel", async () => {
  createDatabaseAtVersion(dataDir, 5, { pdi: "plain" });
  // 1ª abertura do M3: migra para 6. No médio, o Objetivo convertido vai para a Lixeira.
  await withApp(async (send) => {
    const { blocks } = (await send("GET", "/api/pdi")).body as unknown as {
      blocks: { term: string; goals: { id: number }[] }[];
    };
    for (const g of blocks.find((b) => b.term === "medium")?.goals ?? [])
      expect((await send("DELETE", `/api/pdi/goals/${g.id}`)).status).toBeLessThan(300);
  });
  const migrated = snapshot();

  // Caminho de volta: código do PDI do fim do M2 sobre o banco na 6.
  const old = join(root, "m2-code");
  mkdirSync(old);
  for (const f of ["pdi.ts", "schemas.ts", "errors.ts"])
    writeFileSync(
      join(old, f),
      execFileSync("git", ["show", `83650a2:src/core/${f}`], { cwd: REPO, encoding: "utf8" }),
    );
  const { createPdi } = (await import(pathToFileURL(join(old, "pdi.ts")).href)) as {
    createPdi: (db: Database.Database) => {
      actions: { create(i: unknown): { id: number }; remove(id: number): boolean };
    };
  };
  let ids = { short: 0, medium: 0, long: 0, trashed: 0 };
  const db = new Database(file());
  const m2 = createPdi(db).actions;
  try {
    ids = {
      short: m2.create({ term: "short", title: "M2 curto", dueDate: "2027-01-10" }).id,
      medium: m2.create({ term: "medium", title: "M2 médio", dueDate: "2027-02-10" }).id,
      long: m2.create({ term: "long", title: "M2 longo", dueDate: "2027-03-10" }).id,
      trashed: m2.create({ term: "short", title: "M2 apagada", dueDate: "2027-01-11" }).id,
    };
    expect(m2.remove(ids.trashed)).toBe(true);
  } finally {
    db.close();
  }
  const orphan = snapshot();
  expect(orphan.actions.filter((a) => a.goal_id === null)).toHaveLength(4);

  // A imagem do M3 abre de novo, 3 vezes.
  const views: unknown[] = [];
  let afterFirst = orphan;
  for (let i = 0; i < 3; i++) {
    views.push(
      await withApp(async (send) => ({
        pdi: (await send("GET", "/api/pdi")).body,
        dash: (await send("GET", "/api/dashboard?year=2026")).body,
      })),
    );
    if (i === 0) afterFirst = snapshot();
    else expect(snapshot()).toEqual(afterFirst);
  }
  expect(views[1]).toEqual(views[0]);
  expect(views[2]).toEqual(views[0]);

  const after = afterFirst;
  expect(after.actions.every((a) => typeof a.goal_id === "number")).toBe(true);
  // Linhas já corretas (de antes do caminho de volta) idênticas campo a campo, e órfãs mudam só goal_id.
  for (const a of migrated.actions) expect(after.actions.find((x) => x.id === a.id)).toEqual(a);
  for (const g of migrated.goals) expect(after.goals.find((x) => x.id === g.id)).toEqual(g);
  for (const a of orphan.actions.filter((x) => x.goal_id === null)) {
    const { goal_id: _g, ...rest } = after.actions.find((x) => x.id === a.id) as Record<string, unknown>;
    const { goal_id: _o, ...was } = a;
    expect(rest).toEqual(was);
  }
  const goalOf = (id: number) => after.goals.find((g) => g.id === after.actions.find((a) => a.id === id)?.goal_id);
  expect(goalOf(ids.short)?.deleted_at).toBeNull();
  expect(goalOf(ids.trashed)).toBe(goalOf(ids.short)); // Ação da Lixeira vai para o mesmo Objetivo ativo
  expect(after.actions.find((a) => a.id === ids.trashed)?.deleted_at).not.toBeNull();
  expect(goalOf(ids.medium)?.text).toBe(NO_GOAL); // só havia Objetivo na Lixeira
  expect(goalOf(ids.medium)?.deleted_at).toBeNull();
  expect(goalOf(ids.medium)?.term).toBe("medium");

  type Block = { term: string; done?: number; total?: number; goals: { actions: { id: number }[] }[] };
  const { pdi, dash } = views[0] as {
    pdi: { blocks: Block[] };
    dash: { pdi: { blocks: Omit<Block, "goals">[]; todo: { id: number; goalText: string }[] } };
  };
  const shown = pdi.blocks.flatMap((b) => b.goals.flatMap((g) => g.actions.map((a) => a.id)));
  for (const id of [ids.short, ids.medium, ids.long]) expect(shown).toContain(id);
  expect(shown).not.toContain(ids.trashed);
  const activeByTerm = (t: string) => after.actions.filter((a) => a.term === t && a.deleted_at === null).length;
  for (const b of pdi.blocks) expect(b.total ?? 0).toBe(activeByTerm(b.term)); // barras contam as reparadas
  expect(dash.pdi.blocks.map((b) => [b.term, b.done, b.total])).toEqual(
    pdi.blocks.map((b) => [b.term, b.done, b.total]),
  );
  const todo = dash.pdi.todo.map((t) => t.id);
  expect(todo).toEqual(expect.arrayContaining([ids.short, ids.medium, ids.long]));
  expect(dash.pdi.todo.find((t) => t.id === ids.medium)?.goalText).toBe(NO_GOAL);
}, 30_000);

it("302 Tester · Órfãs em vários prazos e Objetivo na Lixeira: 1 Objetivo novo só onde falta; reabrir 3 vezes não muda nada", async () => {
  await withApp(async () => undefined); // banco novo na 6
  const db = new Database(file());
  const goal = (term: string, text: string, del: string | null) =>
    Number(
      db
        .prepare(
          "INSERT INTO pdi_goal (pdi_id, term, text, created_at, updated_at, deleted_at) VALUES (1, ?, ?, ?, ?, ?)",
        )
        .run(term, text, T0, T0, del).lastInsertRowid,
    );
  const act = (term: string, title: string, del: string | null, goalId: number | null = null) =>
    Number(
      db
        .prepare(
          `INSERT INTO pdi_action (pdi_id, goal_id, term, title, due_date, status, created_at, updated_at, deleted_at)
           VALUES (1, ?, ?, ?, '2027-01-01', 'todo', ?, ?, ?)`,
        )
        .run(goalId, term, title, T0, T0, del).lastInsertRowid,
    );
  const gDel = goal("short", "Na Lixeira", DEL);
  const gShort = goal("short", "Ativo curto", null);
  const gMedDel = goal("medium", "Médio só na Lixeira", DEL);
  const keep = act("short", "Já ligada", null, gShort);
  const keepTrash = act("medium", "Levada com o Objetivo", DEL, gMedDel);
  const o: number[] = [
    act("short", "o1", null),
    act("short", "o2", DEL),
    act("medium", "o3", null),
    act("medium", "o4", DEL),
    act("long", "o5", DEL),
  ];
  db.close();
  const before = snapshot();

  await withApp(async () => undefined);
  const first = snapshot();
  await withApp(async () => undefined);
  await withApp(async () => undefined);
  expect(snapshot()).toEqual(first);

  const created = first.goals.filter((g) => !before.goals.some((b) => b.id === g.id));
  expect(created.map((g) => [g.term, g.text, g.deleted_at])).toEqual(
    [
      ["long", NO_GOAL, null],
      ["medium", NO_GOAL, null],
    ].sort(),
  );
  const gid = (id: number | undefined) => first.actions.find((a) => a.id === id)?.goal_id;
  expect([gid(o[0]), gid(o[1])]).toEqual([gShort, gShort]);
  expect(gid(o[0])).not.toBe(gDel);
  const med = created.find((g) => g.term === "medium")?.id;
  expect([gid(o[2]), gid(o[3])]).toEqual([med, med]);
  expect(gid(o[4])).toBe(created.find((g) => g.term === "long")?.id);
  // Linhas corretas idênticas; órfãs só mudam goal_id; Lixeira mantém deleted_at.
  for (const id of [keep, keepTrash])
    expect(first.actions.find((a) => a.id === id)).toEqual(before.actions.find((a) => a.id === id));
  for (const g of before.goals) expect(first.goals.find((x) => x.id === g.id)).toEqual(g);
  for (const id of o) {
    const { goal_id: _a, ...a } = first.actions.find((x) => x.id === id) as Record<string, unknown>;
    const { goal_id: _b, ...b } = before.actions.find((x) => x.id === id) as Record<string, unknown>;
    expect(a).toEqual(b);
  }
  expect(first.pdi).toEqual(before.pdi);
});
