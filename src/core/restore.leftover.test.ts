// Ticket 606, momento 2: os 4 casos de "Riscos e cuidados" que faltavam.
// Usa restoreBackup direto (com rename injetado). Tudo em pastas temporárias dentro de .tmp/.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabaseAtVersion, inspectDatabase, LATEST_SCHEMA_VERSION } from "../testing/old-database.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { openPortfolio } from "./index.ts";
import { restoreBackup } from "./restore.ts";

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

describe("606 · D-01 sobra de .restore-old sem saída", () => {
  // Defeito apontado pelo Revisor: a mensagem manda restaurar a mais recente e DEPOIS apagar a pasta,
  // mas o restaurar recusa enquanto a pasta existe (e ela fica dentro do volume, fora do alcance do usuário leigo).
  // Regra nova (ticket 606, item 7): a sobra é guardada numa pasta própria em BACKUP_DIR e o restaurar segue.
  it("restaurar a mais recente funciona, a sobra sai da pasta de dados e fica guardada, sem apagar nada", async () => {
    makeCopy(copyDir);
    makeCopy(join(backupDir, "2026-12-10_080000"));
    mkdirSync(join(dataDir, ".restore-old"), { recursive: true });
    writeFileSync(join(dataDir, ".restore-old", "portfolio.db"), "sobra");
    const latest = join(backupDir, "2026-12-10_080000");
    const result = await restoreBackup({ dataDir, backupDir, source: latest, now: NOW });
    expect(existsSync(join(dataDir, ".restore-old"))).toBe(false);
    expect(result.leftoverSaved).toBeTruthy();
    expect(readFileSync(join(backupDir, result.leftoverSaved as string, "portfolio.db"), "utf8")).toBe("sobra");
    expect(existsSync(latest)).toBe(true);
    expect(inspectDatabase(join(dataDir, "portfolio.db"))).toBeTruthy();
    const kept = join(backupDir, result.safetyBackup as string, "attachments", "99.pdf");
    expect(readFileSync(kept, "utf8")).toBe("anexo do estado atual");
  });
});
