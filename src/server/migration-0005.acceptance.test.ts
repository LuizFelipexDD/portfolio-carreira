// Ticket 203 · Critério 8 e R1 (ADR 0007): migração 0005 sobre um banco da versão 4 (fim do 202) com dados de todos
// os tipos. Cópia antes com schemaVersion 4, user_version vira 5, linhas antigas idênticas; cópia que falha: nada
// migra. Também R8: o ensaio Docker cria um Resultado. Tudo numa pasta temporária.
// O banco da versão 4 precisa da 0004 do 202: na branch do 203 este arquivo só fica verde depois de trazer a main.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createDatabaseAtVersion,
  inspectDatabase,
  LATEST_SCHEMA_VERSION,
  legacyRows,
} from "../testing/old-database.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { buildApp } from "./app.ts";

setSlowIoTimeout();

const SERVER_MAIN = fileURLToPath(new URL("./main.ts", import.meta.url));
const MIGRATION = fileURLToPath(new URL("../core/migrations/0005-outcome.sql", import.meta.url));
const REHEARSAL = fileURLToPath(new URL("../../scripts/docker-rehearsal.ts", import.meta.url));
const projectBackups = join(import.meta.dirname, "..", "..", "backups");
const NOW = new Date(2026, 11, 9, 16, 0, 0); // pasta 2026-12-09_160000
const OLD_TABLES = ["delivery", "pdi", "pdi_action", "feedback", "course"];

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
  root = mkdtempSync(join(tmpdir(), "portfolio-203-migration-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

// 302: a 0006 acrescenta só a coluna goal_id em pdi_action; o resto da linha tem de ficar igual.
const withoutGoalId = (rows: unknown) => (rows as Record<string, unknown>[]).map(({ goal_id: _g, ...r }) => r);

describe("203 · Migração 0005 sobre um banco da versão 4", () => {
  it("R1 · 0005-outcome.sql é só aditiva: nenhum ALTER, DROP, RENAME, DELETE ou UPDATE", () => {
    const sql = readFileSync(MIGRATION, "utf8").replace(/--.*$/gm, "");
    expect(sql).not.toMatch(/\b(ALTER|DROP|RENAME|DELETE\s+FROM|UPDATE)\b/i);
    expect(sql).toMatch(/CREATE TABLE\s+outcome\b/i);
    expect(sql).toMatch(/CREATE TABLE\s+outcome_delivery\b/i);
    expect(sql).toMatch(/CREATE INDEX[\s\S]*outcome_delivery\s*\(\s*delivery_id\s*\)/i);
  });

  it("Critério 8 · O servidor copia na versão 4, migra para 5, e as linhas antigas ficam idênticas", async () => {
    const dbFile = createDatabaseAtVersion(dataDir, 4);
    const before = inspectDatabase(dbFile);
    expect(before.userVersion).toBe(4);
    expect(before.rows.course).toHaveLength(3);

    await (await buildApp({ dataDir, port: 3242, backupDir, now: () => NOW })).close();

    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(LATEST_SCHEMA_VERSION); // 302: a 0006 segue a 0005 na mesma partida
    expect(after.tables).toEqual(expect.arrayContaining(["outcome", "outcome_delivery"]));
    for (const t of OLD_TABLES)
      expect(t === "pdi_action" ? withoutGoalId(legacyRows(after.rows)[t]) : legacyRows(after.rows)[t], t).toEqual(
        before.rows[t],
      ); // 302: sem goal_id

    const copies = readdirSync(backupDir);
    expect(copies).toEqual(["2026-12-09_160000"]);
    const copy = join(backupDir, copies[0] as string);
    expect(JSON.parse(readFileSync(join(copy, "manifest.json"), "utf8")).schemaVersion).toBe(4);
    const inCopy = inspectDatabase(join(copy, "portfolio.db"));
    expect(inCopy.tables).not.toContain("outcome");
    for (const t of OLD_TABLES) expect(inCopy.rows[t], t).toEqual(before.rows[t]);
  });

  it("Critério 8 · Com a cópia forçada a falhar, o servidor sai e o banco fica na 4, sem as tabelas novas", async () => {
    const dbFile = createDatabaseAtVersion(dataDir, 4);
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
        child.kill(); // espera o exit abaixo: no Windows o banco fica travado até o processo sair
      }, 8_000);
      child.on("exit", (c) => {
        clearTimeout(timer);
        resolve(timedOut ? "running" : c);
      });
    });
    expect(code).not.toBe("running");
    expect(code).not.toBe(0);
    const after = inspectDatabase(dbFile);
    expect(after).toEqual(before);
    expect(after.tables).not.toContain("outcome");
  }, 20_000);
});

describe("203 · R8 · Ensaio Docker", () => {
  it("NEW_KINDS ganha outcomes, sem perder feedbacks", () => {
    const text = readFileSync(REHEARSAL, "utf8");
    const block = text.match(/NEW_KINDS\s*=\s*\[([\s\S]*?)\]\s*as const/)?.[1] ?? "";
    expect(block).toMatch(/plural:\s*"feedbacks"/);
    expect(block).toMatch(/plural:\s*"outcomes"/);
  });
});
