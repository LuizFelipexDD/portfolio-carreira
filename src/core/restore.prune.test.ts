// Ticket 606 (Tester): a limpeza normal das 30 cópias nunca apaga as pastas de sobra do restaurar.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabaseAtVersion } from "../testing/old-database.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { BACKUPS_KEPT, backupDatabase } from "./backup.ts";
import { openPortfolio } from "./index.ts";

setSlowIoTimeout();

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-606-prune-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

describe("606 · limpeza de cópias e pastas de sobra", () => {
  it("backupDatabase poda as cópias antigas (passando de 30) mas mantém sobra-restaurar_ e anexos-antes-de-restaurar_", async () => {
    const dataDir = join(root, "data");
    const backupDir = join(root, "backups");
    createDatabaseAtVersion(dataDir, 5);
    openPortfolio({ dataDir, migration: "apply" }).close();
    const db = new Database(join(dataDir, "portfolio.db"));
    for (let i = 1; i <= 35; i += 1) {
      const dir = join(
        backupDir,
        `2026-10-${String(i).padStart(2, "0")}_090000`.replace("-10-3", "-11-0").replace("-10-3", "-11-0"),
      );
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "portfolio.db"), "x");
    }
    const leftovers = ["sobra-restaurar_2026-01-01_000000", "anexos-antes-de-restaurar_2026-01-01_000000"];
    for (const name of leftovers) {
      mkdirSync(join(backupDir, name), { recursive: true });
      writeFileSync(join(backupDir, name, "dado.txt"), "guardado");
    }
    await backupDatabase(db, backupDir, new Date("2026-12-12T10:00:00Z"));
    db.close();
    const names = readdirSync(backupDir);
    for (const name of leftovers) expect(existsSync(join(backupDir, name, "dado.txt")), name).toBe(true);
    expect(names.filter((n) => /^\d{4}-\d{2}-\d{2}_\d{6}$/.test(n))).toHaveLength(BACKUPS_KEPT);
  });
});
