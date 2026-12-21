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
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { openPortfolio } from "./index.ts";
import { RESTORE_RUNNING_MESSAGE, RestoreError, restoreBackup } from "./restore.ts";

setSlowIoTimeout();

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
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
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
  rmSync(src, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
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

// Cada um cria 30 cópias em disco: sob carga passa de 5 s, então tem tempo-limite próprio.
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
  }, 30_000);
});

describe("606 · sobra de .restore-old (um restaurar parou no meio)", () => {
  it("guarda a sobra numa pasta própria em BACKUP_DIR, diz o nome e segue", async () => {
    makeCopy(copyDir);
    mkdirSync(join(dataDir, ".restore-old", "attachments"), { recursive: true });
    writeFileSync(join(dataDir, ".restore-old", "attachments", "7.pdf"), "anexo da sobra");
    const result = await restoreBackup({ dataDir, backupDir, source: copyDir, now: NOW });
    expect(result.leftoverSaved).toMatch(/^sobra-restaurar_\d{4}-\d{2}-\d{2}_\d{6}$/);
    const saved = join(backupDir, result.leftoverSaved as string);
    expect(readFileSync(join(saved, "attachments", "7.pdf"), "utf8")).toBe("anexo da sobra");
    expect(existsSync(join(dataDir, ".restore-old"))).toBe(false);
    expect(readFileSync(join(dataDir, "attachments", "1.pdf"), "utf8")).toBe("anexo da cópia");
  });

  it("a limpeza das 30 cópias nunca apaga a sobra guardada", async () => {
    for (let i = 0; i < 30; i += 1) makeCopy(join(backupDir, `2026-11-${String(i + 1).padStart(2, "0")}_090000`));
    mkdirSync(join(dataDir, ".restore-old"), { recursive: true });
    writeFileSync(join(dataDir, ".restore-old", "portfolio.db"), "sobra");
    const result = await restoreBackup({ dataDir, backupDir, source: join(backupDir, "2026-11-30_090000"), now: NOW });
    expect(readdirSync(backupDir)).toContain(result.leftoverSaved);
    expect(readFileSync(join(backupDir, result.leftoverSaved as string, "portfolio.db"), "utf8")).toBe("sobra");
  }, 30_000);

  it("se não consegue guardar a sobra, recusa sem mudar nada", async () => {
    makeCopy(copyDir);
    mkdirSync(join(dataDir, ".restore-old"), { recursive: true });
    writeFileSync(join(dataDir, ".restore-old", "portfolio.db"), "sobra");
    const blocked = join(root, "nao-e-pasta");
    writeFileSync(blocked, "um arquivo no lugar da pasta de cópias");
    const before = current();
    const error = await restoreBackup({ dataDir, backupDir: blocked, source: copyDir, now: NOW }).catch((e) => e);
    expect(error).toBeInstanceOf(RestoreError);
    expect(error.message).toContain("Nada foi trocado");
    expect(current()).toEqual(before);
    expect(readFileSync(join(dataDir, ".restore-old", "portfolio.db"), "utf8")).toBe("sobra");
  });
});

describe("606 · retrabalho 1 do Revisor", () => {
  it("se o desfazer da troca também falha, a mensagem não diz 'Nada foi trocado' e cita a cópia", async () => {
    makeCopy(copyDir);
    let calls = 0;
    const rename = (from: string, to: string) => {
      calls += 1;
      if (calls === 2) {
        // Quebra o desfazer: some com o destino do 1º rename antes de lançar.
        rmSync(join(dataDir, ".restore-old", "attachments"), { recursive: true, force: true });
        throw new Error("falha injetada");
      }
      renameSyncReal(from, to);
    };
    const error = await restoreBackup({ dataDir, backupDir, source: copyDir, now: NOW, rename }).catch((e) => e);
    expect(error).toBeInstanceOf(RestoreError);
    expect(error.message).not.toContain("Nada foi trocado");
    expect(error.message).toContain(`restaure a cópia ${readdirSync(backupDir)[0]}`);
  });

  it("com anexos e sem banco, os anexos atuais ficam guardados em BACKUP_DIR", async () => {
    makeCopy(copyDir);
    rmSync(join(dataDir, "portfolio.db"));
    const result = await restoreBackup({ dataDir, backupDir, source: copyDir, now: NOW });
    expect(result.safetyBackup).toMatch(/^anexos-antes-de-restaurar_/);
    expect(readFileSync(join(backupDir, result.safetyBackup as string, "99.pdf"), "utf8")).toBe(
      "anexo do estado atual",
    );
    expect(readFileSync(join(dataDir, "attachments", "1.pdf"), "utf8")).toBe("anexo da cópia");
  });
});
