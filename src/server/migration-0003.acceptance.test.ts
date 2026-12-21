// Ticket 201 · Critério 7 e R1 (ADR 0007): migração 0003 sobre um banco da versão 2 (fim do M1) com dados.
// Cópia antes com schemaVersion 2, user_version vira 3, linhas do M1 idênticas; cópia que falha: nada migra.
// Tudo numa pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { LATEST_SCHEMA_VERSION } from "../testing/old-database.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { createV2Database, inspectV2 } from "../testing/v2-database.ts";
import { buildApp } from "./app.ts";

setSlowIoTimeout();

const SERVER_MAIN = fileURLToPath(new URL("./main.ts", import.meta.url));
const MIGRATION_0003 = fileURLToPath(new URL("../core/migrations/0003-feedback.sql", import.meta.url));
const projectBackups = join(import.meta.dirname, "..", "..", "backups");
const NOW = new Date(2026, 11, 9, 14, 0, 0); // pasta 2026-12-09_140000

let root: string;
let dataDir: string;
let backupDir: string;
let dbFile: string;
let projectBackupsBefore: string[] | null;

beforeAll(() => {
  projectBackupsBefore = existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null;
});
afterAll(() => {
  expect(existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null).toEqual(projectBackupsBefore);
});
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-201-migration-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
  dbFile = createV2Database(dataDir);
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

// 302: a 0006 acrescenta só a coluna goal_id em pdi_action; o resto da linha tem de ficar igual.
// 802: a 0012 acrescenta done_on em pdi_action (NULL nas linhas antigas); o resto da linha tem de ficar igual.
const withoutGoalId = (rows: unknown) =>
  (rows as Record<string, unknown>[]).map(({ goal_id: _g, done_on: _d, ...r }) => r);
// M7 (702): a 0011 acrescenta result e result_metric em delivery; o resto da linha tem de ficar igual.
const withoutM7Columns = (rows: unknown) =>
  (rows as Record<string, unknown>[]).map(({ result: _r, result_metric: _m, ...r }) => r);

describe("201 · Migração 0003 sobre um banco da versão 2", () => {
  it("R1 · 0003-feedback.sql é só aditiva: nenhum ALTER, DROP ou RENAME, nem toca delivery, pdi ou pdi_action", () => {
    const sql = readFileSync(MIGRATION_0003, "utf8").replace(/--.*$/gm, "");
    expect(sql).not.toMatch(/\b(ALTER|DROP|RENAME|DELETE|UPDATE)\b/i);
    expect(sql).not.toMatch(/\b(delivery|pdi|pdi_action)\b/i);
    expect(sql).toMatch(/CREATE TABLE\s+feedback/i);
    expect(sql).toMatch(/CREATE INDEX[\s\S]*feedback[\s\S]*\(\s*date\s*\)[\s\S]*WHERE\s+deleted_at IS NULL/i);
  });

  it("Critério 7 · O servidor copia na versão 2, migra para 3, e Entregas, PDI, Ação e Lixeira ficam iguais", async () => {
    const before = inspectV2(dbFile);
    expect(before.userVersion).toBe(2);

    await (await buildApp({ dataDir, port: 3222, backupDir, now: () => NOW })).close();

    const after = inspectV2(dbFile);
    expect(after.userVersion).toBe(LATEST_SCHEMA_VERSION); // 302: a 0004 a 0006 seguem a 0003 na mesma partida
    expect(after.tables).toContain("feedback");
    expect(withoutM7Columns(after.delivery)).toEqual(before.delivery); // M7: sem result e result_metric (0011)
    expect(after.pdi).toEqual(before.pdi);
    expect(withoutGoalId(after.pdi_action)).toEqual(before.pdi_action); // 302: sem a coluna nova goal_id

    const copies = readdirSync(backupDir);
    expect(copies).toEqual(["2026-12-09_140000"]);
    const copy = join(backupDir, copies[0] as string);
    expect(JSON.parse(readFileSync(join(copy, "manifest.json"), "utf8")).schemaVersion).toBe(2);
    const inCopy = inspectV2(join(copy, "portfolio.db"));
    expect(inCopy.tables).not.toContain("feedback");
    expect(inCopy.delivery).toEqual(before.delivery);
  });

  it("Critério 7 · Com a cópia forçada a falhar, o servidor sai e o banco fica na 2, sem a tabela feedback", async () => {
    const before = inspectV2(dbFile);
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
    const after = inspectV2(dbFile);
    expect(after).toEqual(before);
    expect(after.tables).not.toContain("feedback");
  }, 20_000);
});
