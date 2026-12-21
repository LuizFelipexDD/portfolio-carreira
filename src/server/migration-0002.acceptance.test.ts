// Ticket 102 · Riscos 1 e 2 (ADR 0007): migração 0002 sobre um banco da versão 1 com dados, cópia antes de migrar,
// servidor que sai sem migrar se a cópia falha, e MCP e CLI de backup que não migram um banco com dados.
// Tudo numa pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts). Os processos rodam de verdade (spawn).
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { LATEST_SCHEMA_VERSION, legacyRows } from "../testing/old-database.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";

setSlowIoTimeout();

/** M7: compara as Entregas sem as colunas que a 0011 acrescenta (result e result_metric). */
const legacy = (rows: unknown[]) => legacyRows({ delivery: rows }).delivery;

import { createV1Database, inspect, V1_DELIVERIES } from "../testing/v1-database.ts";
import { buildApp } from "./app.ts";

const SERVER_MAIN = fileURLToPath(new URL("./main.ts", import.meta.url));
const MCP_MAIN = fileURLToPath(new URL("../mcp/main.ts", import.meta.url));
const CLI_BACKUP = fileURLToPath(new URL("../cli/backup.ts", import.meta.url));
const projectBackups = join(import.meta.dirname, "..", "..", "backups");
const NOW = new Date(2026, 11, 9, 13, 5, 7); // hora local: pasta 2026-12-09_130507

let root: string;
let dataDir: string;
let backupDir: string;
let dbFile: string;
let projectBackupsBefore: string[] | null;
const running: ChildProcess[] = [];

beforeAll(() => {
  projectBackupsBefore = existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null;
});

afterAll(() => {
  // Regra do usuário: nada de teste em ./backups (docs/TEAM.md).
  expect(existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null).toEqual(projectBackupsBefore);
});

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-102-migration-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
  dbFile = createV1Database(dataDir);
});

afterEach(async () => {
  for (const child of running.splice(0)) {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      await exited;
    }
  }
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

/** Roda um processo com DATA_DIR na pasta do teste. Se não sair em 8 s, devolve code "running" e o encerra. */
function run(script: string, env: Record<string, string>, stdin = "") {
  return new Promise<{ code: number | null | "running"; out: string }>((resolve, reject) => {
    const base: NodeJS.ProcessEnv = { ...process.env, DATA_DIR: dataDir, ...env };
    if (!("BACKUP_DIR" in env)) delete base.BACKUP_DIR;
    const child = spawn(process.execPath, [script], { cwd: root, env: base });
    running.push(child);
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
    });
    child.stderr.on("data", (chunk) => {
      out += chunk;
    });
    const timer = setTimeout(() => resolve({ code: "running", out }), 8_000);
    child.on("error", reject);
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve({ code, out });
    });
    child.stdin.end(stdin);
  });
}

const copies = () => (existsSync(backupDir) ? readdirSync(backupDir).sort() : []);

describe("102 · Migração 0002 sobre um banco da versão 1", () => {
  it("Risco 1 e 2 · Quando o servidor liga, então faz a cópia na versão 1, migra para a 2 e as 3 Entregas continuam iguais, campo a campo", async () => {
    const app = await buildApp({ dataDir, port: 3212, backupDir, now: () => NOW });
    await app.close();

    const after = inspect(dbFile);
    expect(after.userVersion).toBe(LATEST_SCHEMA_VERSION); // 302: a 0003 a 0006 seguem a 0002 na mesma partida
    expect(after.tables).toEqual(expect.arrayContaining(["delivery", "pdi", "pdi_action"]));
    expect(legacy(after.deliveries)).toEqual(V1_DELIVERIES);

    // Uma cópia só: a de antes da migração vale como a cópia da partida.
    expect(copies()).toEqual(["2026-12-09_130507"]);
    const copy = join(backupDir, "2026-12-09_130507");
    const manifest = JSON.parse(readFileSync(join(copy, "manifest.json"), "utf8"));
    expect(manifest.schemaVersion).toBe(1);
    const inCopy = inspect(join(copy, "portfolio.db"));
    expect(inCopy.userVersion).toBe(1);
    expect(inCopy.tables).not.toContain("pdi_action");
    expect(inCopy.deliveries).toEqual(V1_DELIVERIES);
  });

  it("Risco 2 · Na partida seguinte, já na versão mais nova (6 desde o 302), sai a cópia comum com schemaVersion 6", async () => {
    await (await buildApp({ dataDir, port: 3212, backupDir, now: () => NOW })).close();
    const later = new Date(NOW.getTime() + 60_000);

    await (await buildApp({ dataDir, port: 3212, backupDir, now: () => later })).close();

    expect(copies()).toEqual(["2026-12-09_130507", "2026-12-09_130607"]);
    const manifest = JSON.parse(readFileSync(join(backupDir, "2026-12-09_130607", "manifest.json"), "utf8"));
    expect(manifest.schemaVersion).toBe(LATEST_SCHEMA_VERSION); // versão mais nova
    expect(legacy(inspect(dbFile).deliveries)).toEqual(V1_DELIVERIES);
  });

  it("Risco 2 · Quando a cópia de antes da migração falha, então o servidor sai sem migrar e o banco não muda", async () => {
    const before = inspect(dbFile);
    const blocked = join(root, "um-arquivo");
    writeFileSync(blocked, "não é pasta");

    const result = await run(SERVER_MAIN, { BACKUP_DIR: blocked, APP_PORT: "0", LISTEN_HOST: "127.0.0.1" });

    expect(result.code, `o servidor devia sair; saída: ${result.out}`).not.toBe("running");
    expect(result.code).not.toBe(0);
    expect(inspect(dbFile)).toEqual(before);
  }, 20_000);

  it("Risco 2 · O MCP não migra um banco da versão 1 com dados: recusa com uma mensagem e o banco não muda", async () => {
    const before = inspect(dbFile);

    const result = await run(MCP_MAIN, {});

    expect(result.code, `o MCP devia recusar; saída: ${result.out}`).not.toBe(0);
    expect(result.code).not.toBe("running");
    expect(result.out.trim()).not.toBe("");
    expect(inspect(dbFile)).toEqual(before);
  }, 20_000);

  it("Risco 2 · A CLI de backup não migra um banco da versão 1 com dados: recusa e o banco não muda", async () => {
    const before = inspect(dbFile);

    const result = await run(CLI_BACKUP, { BACKUP_DIR: backupDir });

    expect(result.code, `a CLI devia recusar; saída: ${result.out}`).not.toBe(0);
    expect(result.code).not.toBe("running");
    expect(inspect(dbFile)).toEqual(before);
  }, 20_000);
});
