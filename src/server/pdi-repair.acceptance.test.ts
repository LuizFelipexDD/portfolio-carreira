// Ticket 302 · Reparo ao abrir o banco (achado 1 do Reviewer, decisão do PM): a imagem do M2, no caminho de volta,
// grava Ações sem goal_id. Ao abrir de novo o banco v6, cada Ação sem Objetivo (ativa ou na Lixeira) vai para o
// 1º Objetivo ativo do mesmo prazo; sem Objetivo ativo, nasce "Sem objetivo definido". Idempotente, não toca no resto.
// Costura: migrate(db), o que todo início do servidor roda, e o GET /api/pdi do servidor. Pasta temporária em .tmp/.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrate, openDatabase } from "../core/db.ts";
import { LATEST_SCHEMA_VERSION } from "../testing/old-database.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { buildApp } from "./app.ts";

setSlowIoTimeout();

const PORT = 3264;
const NO_GOAL = "Sem objetivo definido";
const T0 = "2026-11-01T10:00:00.000Z";
const DELETED = "2026-12-01T12:00:00.000Z";

let root: string;
let dataDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-302-repair-"));
  dataDir = join(root, "data");
  const db = openDatabase(dataDir);
  migrate(db); // banco novo já na versão 6
  expect(db.pragma("user_version", { simple: true })).toBe(LATEST_SCHEMA_VERSION);
  db.close();
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

function sql<T>(fn: (db: Database.Database) => T): T {
  const db = new Database(join(dataDir, "portfolio.db"));
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

/** Objetivo gravado pelo código do M3. */
const addGoal = (term: string, text: string, deletedAt: string | null = null) =>
  sql(
    (db) =>
      db
        .prepare(
          "INSERT INTO pdi_goal (pdi_id, term, text, created_at, updated_at, deleted_at) VALUES (1, ?, ?, ?, ?, ?)",
        )
        .run(term, text, T0, T0, deletedAt).lastInsertRowid as number,
  );

/** Ação gravada como a imagem do M2 grava: sem goal_id (o código antigo não conhece a coluna). */
const addM2Action = (term: string, title: string, deletedAt: string | null = null) =>
  sql(
    (db) =>
      db
        .prepare(
          `INSERT INTO pdi_action (pdi_id, term, title, due_date, status, created_at, updated_at, deleted_at)
           VALUES (1, ?, ?, '2026-12-20', 'todo', ?, ?, ?)`,
        )
        .run(term, title, T0, T0, deletedAt).lastInsertRowid as number,
  );

/** Ação gravada pelo M3, já com Objetivo. */
const addM3Action = (goalId: number, term: string, title: string) =>
  sql(
    (db) =>
      db
        .prepare(
          `INSERT INTO pdi_action (pdi_id, goal_id, term, title, due_date, status, created_at, updated_at)
           VALUES (1, ?, ?, ?, '2026-12-15', 'doing', ?, ?)`,
        )
        .run(goalId, term, title, T0, T0).lastInsertRowid as number,
  );

const reopen = () => {
  const db = openDatabase(dataDir);
  try {
    migrate(db);
  } finally {
    db.close();
  }
};

const snapshot = () =>
  sql((db) => ({
    goals: db.prepare("SELECT * FROM pdi_goal ORDER BY id").all() as Record<string, unknown>[],
    actions: db.prepare("SELECT * FROM pdi_action ORDER BY id").all() as Record<string, unknown>[],
    pdi: db.prepare("SELECT * FROM pdi ORDER BY id").all(),
  }));
const nullGoalCount = () =>
  sql((db) => (db.prepare("SELECT COUNT(*) AS n FROM pdi_action WHERE goal_id IS NULL").get() as { n: number }).n);

describe("302 · Reparo · Ações sem Objetivo ao abrir o banco v6", () => {
  it("Ação sem goal_id num prazo com Objetivo vai para o 1º Objetivo ativo do prazo; só goal_id muda", () => {
    addGoal("short", "Apagado antes", DELETED); // Objetivo na Lixeira não conta
    const first = addGoal("short", "Primeiro ativo");
    addGoal("short", "Segundo ativo");
    const id = addM2Action("short", "Criada na imagem do M2");
    const before = snapshot();

    reopen();

    const after = snapshot();
    const row = after.actions.find((a) => a.id === id);
    expect(row?.goal_id).toBe(first);
    const { goal_id: _a, ...restAfter } = row as Record<string, unknown>;
    const { goal_id: _b, ...restBefore } = before.actions.find((a) => a.id === id) as Record<string, unknown>;
    expect(restAfter).toEqual(restBefore);
    expect(after.goals).toEqual(before.goals); // nenhum Objetivo novo quando já há um ativo
    expect(nullGoalCount()).toBe(0);
  });

  it('Ação sem goal_id num prazo sem Objetivo ativo ganha "Sem objetivo definido" no mesmo prazo', () => {
    addGoal("medium", "Só na Lixeira", DELETED);
    const id = addM2Action("medium", "Ação do médio no M2");

    reopen();

    const { goals, actions } = snapshot();
    const created = goals.filter((g) => g.term === "medium" && g.deleted_at === null);
    expect(created).toHaveLength(1);
    expect(created[0]?.text).toBe(NO_GOAL);
    expect(actions.find((a) => a.id === id)?.goal_id).toBe(created[0]?.id);
    expect(goals.filter((g) => g.term !== "medium")).toHaveLength(0); // outros prazos intocados
    expect(nullGoalCount()).toBe(0);
  });

  it("Ação na Lixeira sem goal_id também ganha Objetivo e continua na Lixeira com a mesma data", () => {
    const g = addGoal("long", "Liderar");
    const id = addM2Action("long", "Apagada no M2", DELETED);

    reopen();

    const row = snapshot().actions.find((a) => a.id === id);
    expect(row?.goal_id).toBe(g);
    expect(row?.deleted_at).toBe(DELETED);
    expect(nullGoalCount()).toBe(0);
  });

  it("Rodar duas vezes dá o mesmo resultado (um só Objetivo novo por prazo, mesmos goal_id)", () => {
    addM2Action("short", "A1");
    addM2Action("short", "A2", DELETED);
    addM2Action("long", "A3");

    reopen();
    const once = snapshot();
    reopen();
    expect(snapshot()).toEqual(once);
    expect(once.goals.filter((g) => g.text === NO_GOAL).map((g) => g.term)).toEqual(
      expect.arrayContaining(["short", "long"]),
    );
    expect(once.goals.filter((g) => g.text === NO_GOAL)).toHaveLength(2);
    const shortIds = new Set(once.actions.filter((a) => a.term === "short").map((a) => a.goal_id));
    expect(shortIds.size).toBe(1); // as duas do curto no mesmo Objetivo
    expect(nullGoalCount()).toBe(0);
  });

  it("Linhas já corretas ficam idênticas (Objetivos, Ações e pdi)", () => {
    const g1 = addGoal("short", "Comunicar");
    const g2 = addGoal("medium", "Mentorar", DELETED);
    addM3Action(g1, "short", "Ler o livro");
    sql((db) =>
      db
        .prepare(
          `INSERT INTO pdi_action (pdi_id, goal_id, term, title, due_date, status, created_at, updated_at, deleted_at)
           VALUES (1, ?, 'medium', 'Levada junto', NULL, 'todo', ?, ?, ?)`,
        )
        .run(g2, T0, T0, DELETED),
    );
    const before = snapshot();

    reopen();

    expect(snapshot()).toEqual(before);
  });
});

describe("302 · Reparo · servidor", () => {
  it("Partindo de banco v6 com Ação do M2 sem goal_id, o GET /api/pdi mostra a Ação debaixo de um Objetivo", async () => {
    const g = addGoal("short", "Comunicar melhor");
    addM3Action(g, "short", "Ação do M3");
    addM2Action("short", "Ação criada no caminho de volta");
    addM2Action("long", "Ação do longo sem Objetivo");

    const app = await buildApp({ dataDir, port: PORT, timeZone: "America/Sao_Paulo" });
    try {
      const res = await app.inject({ method: "GET", url: "/api/pdi", headers: { host: `localhost:${PORT}` } });
      expect(res.statusCode).toBe(200);
      type Block = { term: string; goals: { text: string; actions: { title: string }[] }[] };
      const { blocks } = res.json() as { blocks: Block[] };
      const titles = (term: string) =>
        blocks.find((b) => b.term === term)?.goals.flatMap((x) => x.actions.map((a) => a.title)) ?? [];
      expect(titles("short")).toEqual(expect.arrayContaining(["Ação do M3", "Ação criada no caminho de volta"]));
      const long = blocks.find((b) => b.term === "long");
      expect(long?.goals.map((x) => x.text)).toEqual([NO_GOAL]);
      expect(titles("long")).toEqual(["Ação do longo sem Objetivo"]);
    } finally {
      await app.close();
    }
    expect(nullGoalCount()).toBe(0);
  });
});
