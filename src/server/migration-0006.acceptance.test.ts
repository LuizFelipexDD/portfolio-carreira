// Ticket 302 · Critérios 1 e 8, regras 1 e 2 e "Como o Tester prova" (ADR 0007): migração 0006 sobre um banco da
// versão 5 (fim do M2) com o PDI preenchido. Cópia antes com schemaVersion 5, user_version vira 6, linhas antigas
// idênticas, Objetivos conforme a regra 2, nenhuma Ação sem goal_id; cópia que falha: o banco fica na 5.
// Caminho de volta: o código do PDI do fim do M2 (83650a2), tirado do git para uma pasta temporária, lista as mesmas
// Ações no banco já migrado. Tudo numa pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts).
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import Database from "better-sqlite3";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createDatabaseAtVersion,
  inspectDatabase,
  LATEST_SCHEMA_VERSION,
  legacyRows,
  V5_PDI,
} from "../testing/old-database.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { buildApp } from "./app.ts";

setSlowIoTimeout();

const SERVER_MAIN = fileURLToPath(new URL("./main.ts", import.meta.url));
const MIGRATIONS_DIR = fileURLToPath(new URL("../core/migrations/", import.meta.url));
const REPO = join(import.meta.dirname, "..", "..");
const projectBackups = join(REPO, "backups");
const NOW = new Date(2026, 11, 10, 16, 0, 0); // pasta 2026-12-10_160000
const PORT = 3262;
const headers = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };
const UNCHANGED = ["delivery", "pdi", "feedback", "course", "outcome", "outcome_delivery"];
const NO_GOAL = "Sem objetivo definido";

type Goal = { id: number; pdi_id: number; term: string; text: string; created_at: string; updated_at: string };
type ApiAction = { id: number; goalId: number; title: string; dueDate: string | null; status: string; term: string };
type ApiGoal = { id: number; text: string; progress: number | null; actions: ApiAction[] };
type ApiBlock = { term: string; progress: number | null; done?: number; total?: number; goals: ApiGoal[] };

let root: string;
let dataDir: string;
let backupDir: string;
let projectBackupsBefore: string[] | null;

beforeAll(() => {
  projectBackupsBefore = existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null;
});
afterAll(() => {
  expect(existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null).toEqual(projectBackupsBefore);
});
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-302-migration-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

const withoutGoalId = (rows: unknown[]) =>
  rows.map((r) => {
    // 802: a 0012 acrescenta done_on (NULL nas linhas antigas); o resto da linha tem de ficar igual.
    const { goal_id: _ignored, done_on: _doneOn, ...rest } = r as Record<string, unknown>;
    return rest;
  });

function readDb<T>(file: string, fn: (db: Database.Database) => T): T {
  const db = new Database(file, { readonly: true });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

const goalsOf = (file: string) =>
  readDb(file, (db) => db.prepare("SELECT * FROM pdi_goal ORDER BY id").all() as Goal[]);

async function migrateWithServer() {
  await (await buildApp({ dataDir, port: PORT, backupDir, now: () => NOW })).close();
}

describe("302 · Migração 0006 sobre um banco da versão 5 com PDI preenchido", () => {
  it("Regra 1 · 0006-pdi-goal.sql é só aditiva: nenhum DROP, RENAME ou DELETE; o único ALTER acrescenta goal_id", () => {
    const name = readdirSync(MIGRATIONS_DIR).find((n) => n.startsWith("0006-"));
    expect(name).toBe("0006-pdi-goal.sql");
    const sql = readFileSync(join(MIGRATIONS_DIR, name ?? "0006-pdi-goal.sql"), "utf8").replace(/--.*$/gm, "");
    expect(sql).not.toMatch(/\b(DROP|RENAME|DELETE\s+FROM)\b/i);
    expect(sql).toMatch(/CREATE TABLE\s+pdi_goal\b/i);
    const alters = sql.match(/ALTER TABLE[^;]*/gi) ?? [];
    expect(alters).toHaveLength(1);
    expect(alters[0]).toMatch(/ALTER TABLE\s+pdi_action\s+ADD COLUMN\s+goal_id\b/i);
    expect(sql).not.toMatch(/UPDATE\s+pdi\s+SET/i); // as colunas antigas do pdi ficam paradas
  });

  it("Critério 1 · Cópia na 5, banco na 6, linhas antigas idênticas, Objetivos da regra 2 e toda Ação com goal_id", async () => {
    const dbFile = createDatabaseAtVersion(dataDir, 5);
    const before = inspectDatabase(dbFile);
    expect(before.userVersion).toBe(5);
    expect(before.rows.pdi_action).toHaveLength(5);

    await migrateWithServer();

    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(LATEST_SCHEMA_VERSION);
    expect(after.tables).toContain("pdi_goal");
    for (const t of UNCHANGED) expect(legacyRows(after.rows)[t], t).toEqual(before.rows[t]);
    expect(withoutGoalId(after.rows.pdi_action ?? [])).toEqual(before.rows.pdi_action);

    const goals = goalsOf(dbFile);
    expect(goals.map((g) => [g.term, g.text])).toEqual([
      ["short", V5_PDI.shortGoal],
      ["medium", NO_GOAL],
      ["long", V5_PDI.longGoal],
    ]);
    for (const g of goals) {
      expect(g).toMatchObject({ pdi_id: 1, created_at: V5_PDI.updatedAt, updated_at: V5_PDI.updatedAt });
      expect((g as Record<string, unknown>).deleted_at).toBeNull();
    }
    const byTerm = Object.fromEntries(goals.map((g) => [g.term, g.id]));
    const actions = readDb(
      dbFile,
      (db) => db.prepare("SELECT id, term, goal_id, deleted_at FROM pdi_action").all() as Record<string, unknown>[],
    );
    for (const a of actions) expect(a.goal_id, `Ação ${a.id}`).toBe(byTerm[a.term as string]);
    expect(actions.some((a) => a.deleted_at !== null)).toBe(true); // a da Lixeira também ganhou Objetivo
    expect(
      readDb(dbFile, (db) => db.prepare("SELECT count(*) AS n FROM pdi_action WHERE goal_id IS NULL").get()),
    ).toEqual({ n: 0 });
    expect(readDb(dbFile, (db) => db.pragma("foreign_key_check"))).toEqual([]);

    const copies = readdirSync(backupDir);
    expect(copies).toEqual(["2026-12-10_160000"]);
    const copy = join(backupDir, copies[0] as string);
    expect(JSON.parse(readFileSync(join(copy, "manifest.json"), "utf8")).schemaVersion).toBe(5);
    const inCopy = inspectDatabase(join(copy, "portfolio.db"));
    expect(inCopy.userVersion).toBe(5);
    expect(inCopy.tables).not.toContain("pdi_goal");
    expect(inCopy.rows.pdi_action).toEqual(before.rows.pdi_action);
  });

  it("Regra 2 · Texto só com espaços e com Ações vira 'Sem objetivo definido'; só espaços e sem Ações: nenhum Objetivo", async () => {
    const dbFile = createDatabaseAtVersion(dataDir, 5, { pdi: "spaces" });
    const before = inspectDatabase(dbFile);
    await migrateWithServer();
    expect(goalsOf(dbFile).map((g) => [g.term, g.text])).toEqual([
      ["short", V5_PDI.shortGoal],
      ["medium", NO_GOAL],
    ]);
    expect(inspectDatabase(dbFile).rows.pdi).toEqual(before.rows.pdi); // os espaços antigos ficam no banco
  });

  it("Critérios 1 e 8 · Pela API: cada texto antigo é o 1º Objetivo do prazo, com as mesmas Ações; 'Sem objetivo definido' pode ser renomeado", async () => {
    const dbFile = createDatabaseAtVersion(dataDir, 5);
    const oldActions = readDb(
      dbFile,
      (db) =>
        db
          .prepare("SELECT id, term, title, due_date, status FROM pdi_action WHERE deleted_at IS NULL ORDER BY id")
          .all() as { id: number; term: string; title: string; due_date: string | null; status: string }[],
    );
    const app = await buildApp({ dataDir, port: PORT, backupDir, now: () => NOW });
    try {
      const res = await app.inject({ method: "GET", url: "/api/pdi", headers });
      expect(res.statusCode).toBe(200);
      const blocks = (res.json() as { blocks: ApiBlock[] }).blocks;
      expect(blocks.map((b) => b.term)).toEqual(["short", "medium", "long"]);
      const [short, medium, long] = blocks as [ApiBlock, ApiBlock, ApiBlock];
      expect(short.goals[0]?.text).toBe(V5_PDI.shortGoal);
      expect(medium.goals.map((g) => g.text)).toEqual([NO_GOAL]);
      expect(long.goals.map((g) => g.text)).toEqual([V5_PDI.longGoal]);
      expect(long.goals[0]?.actions).toEqual([]);

      const seen = blocks.flatMap((b) =>
        b.goals.flatMap((g) =>
          g.actions.map((a) => ({ id: a.id, term: b.term, title: a.title, due_date: a.dueDate, status: a.status })),
        ),
      );
      expect(seen.sort((a, b) => a.id - b.id)).toEqual(oldActions);
      // Curto: 1 Feita de 3 ativas (a da Lixeira não conta).
      expect(short).toMatchObject({ done: 1, total: 3 });

      const rename = await app.inject({
        method: "PUT",
        url: `/api/pdi/goals/${medium.goals[0]?.id}`,
        headers,
        payload: JSON.stringify({ text: "Chegar a Pleno" }),
      });
      expect(rename.statusCode).toBe(200);
      const again = (await app.inject({ method: "GET", url: "/api/pdi", headers })).json() as { blocks: ApiBlock[] };
      expect(again.blocks[1]?.goals.map((g) => g.text)).toEqual(["Chegar a Pleno"]);
    } finally {
      await app.close();
    }
  });

  it("ADR 0007 · Com a cópia forçada a falhar, o servidor sai e o banco fica na 5, sem pdi_goal", async () => {
    const dbFile = createDatabaseAtVersion(dataDir, 5);
    const before = inspectDatabase(dbFile);
    const blocked = join(root, "um-arquivo");
    writeFileSync(blocked, "não é pasta");
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DATA_DIR: dataDir,
      BACKUP_DIR: blocked,
      APP_PORT: "0",
      LISTEN_HOST: "127.0.0.1",
    };
    const code = await new Promise<number | null | "running">((resolve) => {
      const child = spawn(process.execPath, [SERVER_MAIN], { cwd: root, env });
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill(); // espera o exit: no Windows o banco fica travado até o processo sair
      }, 8_000);
      child.on("exit", (c) => {
        clearTimeout(timer);
        resolve(timedOut ? "running" : c);
      });
    });
    expect(code).not.toBe("running");
    expect(code).not.toBe(0);
    expect(inspectDatabase(dbFile)).toEqual(before);
    // Sem a 0006 no código, o servidor liga normalmente: este caso só vale com a 0006 pendente.
    expect(readdirSync(MIGRATIONS_DIR).some((n) => n.startsWith("0006-"))).toBe(true);
  }, 20_000);

  it("Caminho de volta · O PDI do fim do M2 (83650a2) abre o banco na 6 e lista as mesmas Ações", async () => {
    const dbFile = createDatabaseAtVersion(dataDir, 5);
    const old = join(root, "m2-code");
    mkdirSync(old);
    for (const f of ["pdi.ts", "schemas.ts", "errors.ts"]) {
      const text = execFileSync("git", ["show", `83650a2:src/core/${f}`], { cwd: REPO, encoding: "utf8" });
      writeFileSync(join(old, f), text);
    }
    // vitest resolve o import de .ts e o "zod" sobe até o node_modules do projeto (a pasta fica em .tmp/).
    const { createPdi } = (await import(pathToFileURL(join(old, "pdi.ts")).href)) as {
      createPdi: (db: Database.Database) => { get(o: { today: string }): { blocks: { actions: { id: number }[] }[] } };
    };
    const ids = (file: string) => {
      const db = new Database(file);
      try {
        return createPdi(db)
          .get({ today: "2026-12-10" })
          .blocks.flatMap((b) => b.actions.map((a) => a.id))
          .sort((a, b) => a - b);
      } finally {
        db.close();
      }
    };
    const before = ids(dbFile);
    expect(before).toHaveLength(4);

    await migrateWithServer();
    expect(inspectDatabase(dbFile).userVersion).toBe(LATEST_SCHEMA_VERSION);
    expect(ids(dbFile)).toEqual(before);
  });
});
