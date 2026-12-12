// Ticket 606, momento 2: os 4 casos de "Riscos e cuidados" que faltavam.
// Usa restoreBackup direto (com rename injetado). Tudo em pastas temporárias dentro de .tmp/.
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync as renameSyncReal,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabaseAtVersion, inspectDatabase, LATEST_SCHEMA_VERSION } from "../testing/old-database.ts";
import { openPortfolio } from "./index.ts";
import { RESTORE_RUNNING_MESSAGE, RestoreError, restoreBackup } from "./restore.ts";

let root: string;
let dataDir: string;
let backupDir: string;
let copyDir: string;
const NOW = new Date("2026-12-12T10:00:00.000Z");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-606-edge-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
  copyDir = join(root, "copia");
  mkdirSync(backupDir, { recursive: true });
  createDatabaseAtVersion(dataDir, 5);
  openPortfolio({ dataDir, migration: "apply" }).close();
  mkdirSync(join(dataDir, "attachments"), { recursive: true });
  writeFileSync(join(dataDir, "attachments", "99.pdf"), "anexo do estado atual");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Cópia válida (banco da versão 4 migrado, diferente do atual) montada na pasta indicada. */
function makeCopy(dir: string, createdAt = "2026-12-01T10:00:00.000Z"): void {
  const src = join(root, `origem-${Math.random().toString(36).slice(2)}`);
  createDatabaseAtVersion(src, 4);
  openPortfolio({ dataDir: src, migration: "apply" }).close();
  mkdirSync(join(dir, "attachments"), { recursive: true });
  cpSync(join(src, "portfolio.db"), join(dir, "portfolio.db"));
  writeFileSync(join(dir, "attachments", "1.pdf"), "anexo da cópia");
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({ createdAt, schemaVersion: LATEST_SCHEMA_VERSION, counts: {} }),
  );
  rmSync(src, { recursive: true, force: true });
}

const current = () => ({
  db: inspectDatabase(join(dataDir, "portfolio.db")),
  attachment: readFileSync(join(dataDir, "attachments", "99.pdf"), "utf8"),
});

describe("606 · programa ligado (conexão WAL aberta no banco atual)", () => {
  it("recusa com a mensagem de parar o sistema e não troca nem guarda nada", async () => {
    makeCopy(copyDir);
    const running = new Database(join(dataDir, "portfolio.db"));
    running.pragma("journal_mode = WAL");
    running.prepare("SELECT 1").get();
    const before = current();
    try {
      await expect(restoreBackup({ dataDir, backupDir, source: copyDir, now: NOW })).rejects.toThrow(
        RESTORE_RUNNING_MESSAGE,
      );
    } finally {
      running.close();
    }
    expect(RESTORE_RUNNING_MESSAGE).toContain("docker compose stop");
    expect(current()).toEqual(before);
    expect(readdirSync(backupDir)).toEqual([]);
    expect(existsSync(join(dataDir, ".restore-new"))).toBe(false);
    expect(existsSync(join(dataDir, ".restore-old"))).toBe(false);
  });
});

describe("606 · falha no meio da troca (rename injetado)", () => {
  it.each([1, 2, 3, 4])("falha no %iº rename: desfaz tudo e diz o nome da cópia guardada", async (failAt) => {
    makeCopy(copyDir);
    const before = current();
    let calls = 0;
    const rename = (from: string, to: string) => {
      calls += 1;
      if (calls === failAt) throw new Error("falha injetada");
      renameSyncReal(from, to);
    };
    const error = await restoreBackup({ dataDir, backupDir, source: copyDir, now: NOW, rename }).catch((e) => e);
    expect(error).toBeInstanceOf(RestoreError);
    const saved = readdirSync(backupDir);
    expect(saved).toHaveLength(1);
    expect(error.message).toContain("Nada foi trocado");
    expect(error.message).toContain(`restaure a cópia ${saved[0]}`);
    expect(current()).toEqual(before);
    expect(existsSync(join(dataDir, ".restore-new"))).toBe(false);
    expect(existsSync(join(dataDir, ".restore-old"))).toBe(false);
    expect(readFileSync(join(copyDir, "attachments", "1.pdf"), "utf8")).toBe("anexo da cópia");
  });
});

describe("606 · restaurar a mais antiga com 30 cópias na pasta", () => {
  it("troca o estado, guarda o de antes e não apaga a cópia restaurada nem outra", async () => {
    const names: string[] = [];
    for (let i = 0; i < 30; i += 1) {
      const name = `2026-11-${String(i + 1).padStart(2, "0")}_090000`;
      names.push(name);
      makeCopy(join(backupDir, name), `2026-11-${String(i + 1).padStart(2, "0")}T09:00:00.000Z`);
    }
    const oldest = join(backupDir, names[0] as string);
    const result = await restoreBackup({ dataDir, backupDir, source: oldest, now: NOW });
    const after = readdirSync(backupDir);
    expect(after).toContain(names[0]);
    for (const n of names) expect(after).toContain(n);
    expect(result.safetyBackup).toBeTruthy();
    expect(after).toContain(result.safetyBackup as string);
    expect(readFileSync(join(dataDir, "attachments", "1.pdf"), "utf8")).toBe("anexo da cópia");
    expect(existsSync(join(dataDir, "attachments", "99.pdf"))).toBe(false);
    expect(readFileSync(join(backupDir, result.safetyBackup as string, "attachments", "99.pdf"), "utf8")).toBe(
      "anexo do estado atual",
    );
    expect(existsSync(oldest)).toBe(true);
  });
});

describe("606 · sobra de .restore-old (um restaurar parou no meio)", () => {
  it("recusa sem trocar nada e aponta a cópia mais recente", async () => {
    makeCopy(copyDir);
    makeCopy(join(backupDir, "2026-12-10_080000"));
    mkdirSync(join(dataDir, ".restore-old"), { recursive: true });
    const before = current();
    const error = await restoreBackup({ dataDir, backupDir, source: copyDir, now: NOW }).catch((e) => e);
    expect(error).toBeInstanceOf(RestoreError);
    expect(error.message).toContain("2026-12-10_080000");
    expect(current()).toEqual(before);
    expect(readdirSync(backupDir)).toEqual(["2026-12-10_080000"]);
  });
});
