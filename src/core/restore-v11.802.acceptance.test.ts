// Ticket 802 · Regra 7: restaurar cópia da versão 11 (antes do M8) depois do M8.
// Escrito ANTES do código (momento 1). Contrato em docs/specs/tests/802.md. Tudo em .tmp/ (vitest.config.ts),
// nunca backups/ nem portfolio-data.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { inspectDatabase, LATEST_SCHEMA_VERSION } from "../testing/old-database.ts";
import { columnsOf, createV11Database, readRows } from "../testing/v11-database.ts";
import { openPortfolioForServer } from "./index.ts";
import { RestoreError, restoreBackup } from "./restore.ts";

// Momento 1 (802): o código ainda não existe; este arquivo falha pelo motivo certo. O FullStack tira estas 3 linhas ao entregar o código.
expect.fail("802: teste escrito antes do código (momento 1), ainda sem a coluna done_on / a leitura do período");

const NOW = new Date(2026, 11, 14, 15, 0, 0);
let root: string;
let dataDir: string;
let backupDir: string;
let copyDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-802-restore-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
  copyDir = join(root, "copia-v11");
  mkdirSync(backupDir, { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Banco atual já no M8 (abre uma versão 11 pelo servidor: cópia antes e migra para a 12). */
async function currentOnM8() {
  createV11Database(dataDir);
  const { portfolio } = await openPortfolioForServer({ dataDir, backupDir, now: NOW });
  portfolio.close();
}

/** Cópia de segurança feita na versão 11 (como a pasta AAAA-MM-DD_HHMMSS): banco 11 e manifest com schemaVersion 11. */
function makeV11Copy() {
  mkdirSync(copyDir, { recursive: true });
  createV11Database(copyDir);
  writeFileSync(
    join(copyDir, "manifest.json"),
    JSON.stringify({
      createdAt: "2026-12-01T10:00:00.000Z",
      schemaVersion: 11,
      counts: { deliveries: 0, feedbacks: 0, courses: 0, appraisals: 0 },
    }),
  );
}

describe("802 · Regra 7: restaurar cópia da versão 11 depois do M8", () => {
  it("Restaurar a cópia 11 é aceito; ao subir, a 0012 roda de novo, nada se perde e as Ações feitas ficam sem data", async () => {
    await currentOnM8();
    const before = inspectDatabase(join(dataDir, "portfolio.db"));
    makeV11Copy();
    const copy = inspectDatabase(join(copyDir, "portfolio.db"));
    expect(copy.userVersion).toBe(11);

    const restored = await restoreBackup({
      dataDir,
      backupDir,
      source: copyDir,
      now: new Date(2026, 11, 14, 15, 5, 0),
    });
    expect(restored.safetyBackup).toBeTruthy();

    // O restaurar não migra: troca o banco da cópia, ainda versão 11.
    const swapped = inspectDatabase(join(dataDir, "portfolio.db"));
    expect(swapped.userVersion).toBe(11);
    expect(swapped.rows).toEqual(copy.rows);

    // O servidor sobe: cópia antes (da versão 11) e migra para >= 12.
    const { portfolio, preMigrationBackup } = await openPortfolioForServer({
      dataDir,
      backupDir,
      now: new Date(2026, 11, 14, 15, 10, 0),
    });
    try {
      expect(preMigrationBackup, "cópia antes de migrar a cópia restaurada").not.toBeNull();
      const after = inspectDatabase(join(dataDir, "portfolio.db"));
      expect(after.userVersion).toBeGreaterThanOrEqual(12);
      expect(columnsOf(join(dataDir, "portfolio.db"), "pdi_action")).toContain("done_on");
      // Nada se perde: todas as linhas da cópia continuam, e só a coluna nova a mais.
      expect(after.tables).toEqual(copy.tables);
      for (const [table, list] of Object.entries(copy.rows)) {
        if (table === "pdi_action") {
          const stripped = (list as Array<Record<string, unknown>>).map(({ done_on: _d, ...rest }) => rest);
          expect(
            (after.rows.pdi_action ?? []).map((r) => {
              const { done_on: _d, ...rest } = r as Record<string, unknown>;
              return rest;
            }),
            table,
          ).toEqual(stripped);
        } else {
          expect(after.rows[table], table).toEqual(list);
        }
      }
      // As Ações feitas voltam sem data (não é inventada, nem veio da cópia anterior).
      const das = readRows<{ id: number; done_on: unknown }>(
        join(dataDir, "portfolio.db"),
        "SELECT id, done_on FROM pdi_action ORDER BY id",
      );
      expect(das.every((r) => r.done_on === null)).toBe(true);
      const done = portfolio.pdi.actions.get(1);
      expect(done).toMatchObject({ status: "done" });
      expect((done as unknown as { doneOn?: unknown })?.doneOn ?? null).toBeNull();
      // E o banco atual (que já tinha a coluna) foi guardado na cópia de segurança do restaurar.
      const currentCopy = inspectDatabase(join(backupDir, restored.safetyBackup as string, "portfolio.db"));
      expect(currentCopy.rows).toEqual(before.rows);
    } finally {
      portfolio.close();
    }
  });

  it("Cópia do M8 (versão 12) no programa antigo continua recusada como 'versão mais nova', sem código novo", async () => {
    await currentOnM8();
    expect(LATEST_SCHEMA_VERSION).toBeGreaterThanOrEqual(12);
    const newer = join(root, "copia-v12");
    mkdirSync(newer, { recursive: true });
    cpSync(join(dataDir, "portfolio.db"), join(newer, "portfolio.db"));
    const manifestVersion = LATEST_SCHEMA_VERSION + 1;
    writeFileSync(
      join(newer, "manifest.json"),
      JSON.stringify({ createdAt: "2026-12-14T10:00:00.000Z", schemaVersion: manifestVersion, counts: {} }),
    );
    writeFileSync(join(newer, "portfolio.db"), readFileSync(join(dataDir, "portfolio.db")));
    // O manifest mais novo é recusado antes mesmo de abrir o banco.
    await expect(restoreBackup({ dataDir, backupDir, source: newer, now: NOW })).rejects.toThrow(
      new RegExp(`versão ${manifestVersion}; este programa vai até a ${LATEST_SCHEMA_VERSION}`),
    );
    await expect(restoreBackup({ dataDir, backupDir, source: newer, now: NOW })).rejects.toBeInstanceOf(RestoreError);
  });
});
