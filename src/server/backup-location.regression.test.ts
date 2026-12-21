// Regressão do ticket 003 (achado 1 do Reviewer, docs/reviews/003.md): fora do Docker, sem BACKUP_DIR
// (ou com BACKUP_DIR vazio), o servidor e a CLI gravam em <DATA_DIR>/backups, nunca em ./backups,
// que é a pasta dos backups reais do compose. Cada teste roda o processo de verdade numa pasta temporária.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setSlowIoTimeout } from "../testing/slow-io.ts";

setSlowIoTimeout();

const SERVER_MAIN = fileURLToPath(new URL("./main.ts", import.meta.url));
const CLI_BACKUP = fileURLToPath(new URL("../cli/backup.ts", import.meta.url));
const NAME = /^\d{4}-\d{2}-\d{2}_\d{6}(-\d+)?$/;

let cwd: string;
let dataDir: string;
const running: ChildProcess[] = [];

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), "portfolio-003-location-"));
  dataDir = join(cwd, "data");
});

afterEach(async () => {
  for (const child of running.splice(0)) {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      await exited;
    }
  }
  rmSync(cwd, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

/** Ambiente sem BACKUP_DIR herdado; extra entra por cima. */
function envWith(extra: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, DATA_DIR: dataDir, ...extra };
  if (!("BACKUP_DIR" in extra)) delete env.BACKUP_DIR;
  return env;
}

function runCli(extra: Record<string, string> = {}): Promise<{ code: number | null; out: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI_BACKUP], { cwd, env: envWith(extra) });
    running.push(child);
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve({ code, out: out.trim() }));
  });
}

/** Sobe o servidor e espera o log do backup da partida. */
function startServer(extra: Record<string, string> = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER_MAIN], {
      cwd,
      env: envWith({ APP_PORT: "0", LISTEN_HOST: "127.0.0.1", ...extra }),
    });
    running.push(child);
    let log = "";
    const timer = setTimeout(() => reject(new Error(`sem log de backup em 15 s: ${log}`)), 15_000);
    child.stdout.on("data", (chunk) => {
      log += chunk;
      if (/backup/i.test(log)) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`servidor saiu com ${code}: ${log}`));
    });
  });
}

const backupsIn = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((n) => NAME.test(n)) : []);

describe("003 · regressão · onde fica o backup fora do Docker", () => {
  it("CLI sem BACKUP_DIR grava em <DATA_DIR>/backups e não cria ./backups", async () => {
    const { code, out } = await runCli();

    expect(code).toBe(0);
    expect(backupsIn(join(dataDir, "backups"))).toEqual([out]);
    expect(existsSync(join(cwd, "backups"))).toBe(false);
  });

  it("CLI com BACKUP_DIR vazio trata como ausente", async () => {
    const { code, out } = await runCli({ BACKUP_DIR: "" });

    expect(code).toBe(0);
    expect(backupsIn(join(dataDir, "backups"))).toEqual([out]);
    expect(existsSync(join(cwd, "backups"))).toBe(false);
  });

  it("CLI com BACKUP_DIR preenchido usa essa pasta", async () => {
    const chosen = join(cwd, "escolhida");

    const { code, out } = await runCli({ BACKUP_DIR: chosen });

    expect(code).toBe(0);
    expect(backupsIn(chosen)).toEqual([out]);
    expect(existsSync(join(cwd, "backups"))).toBe(false);
  });

  it("Servidor sem BACKUP_DIR faz o backup da partida em <DATA_DIR>/backups e não cria ./backups", async () => {
    await startServer();

    expect(backupsIn(join(dataDir, "backups"))).toHaveLength(1);
    expect(existsSync(join(cwd, "backups"))).toBe(false);
  }, 20_000);

  it("Servidor com BACKUP_DIR vazio trata como ausente", async () => {
    await startServer({ BACKUP_DIR: "" });

    expect(backupsIn(join(dataDir, "backups"))).toHaveLength(1);
    expect(existsSync(join(cwd, "backups"))).toBe(false);
  }, 20_000);
});
