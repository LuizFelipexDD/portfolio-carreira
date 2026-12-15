// Ticket 802 · Regras 1, 2 e 8: migração 0012-pdi-action-done-on.sql sobre um banco da versão 11 (fim do M7).
// Escrito ANTES do código (momento 1). Contrato em docs/specs/tests/802.md. Dados só em .tmp/ (vitest.config.ts).
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolioForServer } from "../core/index.ts";
import { inspectDatabase } from "../testing/old-database.ts";
import { columnsOf, createV11Database, readRows, V11_ACTIONS } from "../testing/v11-database.ts";

// Momento 1 (802): o código ainda não existe; este arquivo falha pelo motivo certo. O FullStack tira estas 3 linhas ao entregar o código.
expect.fail("802: teste escrito antes do código (momento 1), ainda sem a coluna done_on / a leitura do período");

const MIGRATIONS_DIR = fileURLToPath(new URL("../core/migrations/", import.meta.url));
const FILE = "0012-pdi-action-done-on.sql";
const NOW = new Date(2026, 11, 14, 10, 0, 0); // pasta 2026-12-14_100000

let root: string;
let dataDir: string;
let backupDir: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-802-migration-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const open = async (now = NOW) => {
  const { portfolio, preMigrationBackup } = await openPortfolioForServer({ dataDir, backupDir, now });
  portfolio.close();
  return preMigrationBackup;
};
type Row = Record<string, unknown>;
const withoutDoneOn = (rows: unknown[]) =>
  (rows as Row[]).map(({ done_on: _d, ...rest }) => rest).sort((a, b) => Number(a.id) - Number(b.id));

describe("802 · Migração 0012 (só aditiva, com cópia antes)", () => {
  it("Regra 1 · O arquivo 0012 só faz ALTER TABLE pdi_action ADD COLUMN done_on TEXT: sem DROP, RENAME, UPDATE, CHECK, índice ou padrão", () => {
    const names = readdirSync(MIGRATIONS_DIR).filter((n) => /^\d{4}-.+\.sql$/.test(n));
    expect(names).toContain(FILE);
    const sql = readFileSync(join(MIGRATIONS_DIR, FILE), "utf8").replace(/--.*$/gm, "");
    expect(sql).not.toMatch(
      /\b(DROP|RENAME|UPDATE|DELETE|INSERT|CHECK|INDEX|DEFAULT|TRIGGER)\b|NOT\s+NULL|CREATE\s+TABLE/i,
    );
    const statements = sql
      .split(";")
      .map((s) => s.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    expect(statements).toEqual([expect.stringMatching(/^ALTER TABLE pdi_action ADD COLUMN done_on TEXT$/i)]);
  });

  it("Regra 1 · Banco 11 aberto pelo servidor: cópia antes com schemaVersion 11 e o banco igual ao de antes", async () => {
    const file = createV11Database(dataDir);
    const before = inspectDatabase(file);
    expect(before.userVersion).toBe(11);
    const copy = await open();
    expect(copy, "a cópia antes da migração tem de existir").not.toBeNull();
    const folders = readdirSync(backupDir);
    expect(folders).toEqual(["2026-12-14_100000"]);
    const dir = join(backupDir, folders[0] as string);
    expect(JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")).schemaVersion).toBe(11);
    const inCopy = inspectDatabase(join(dir, "portfolio.db"));
    expect(inCopy.userVersion).toBe(11);
    expect(columnsOf(join(dir, "portfolio.db"), "pdi_action")).not.toContain("done_on");
    for (const [table, list] of Object.entries(before.rows)) expect(inCopy.rows[table], table).toEqual(list);
  });

  it("Regras 1 e 2 · Depois: versão 12, só a coluna done_on a mais, todas as linhas iguais e done_on NULL em todas (Lixeira incluída)", async () => {
    const file = createV11Database(dataDir);
    const before = inspectDatabase(file);
    const colsBefore = columnsOf(file, "pdi_action");
    await open();
    const after = inspectDatabase(file);
    expect(after.userVersion).toBeGreaterThanOrEqual(12);
    expect(after.tables).toEqual(before.tables);
    expect(columnsOf(file, "pdi_action")).toEqual([...colsBefore, "done_on"]);
    // Nenhuma data inventada: nem updated_at, nem created_at, nem hoje.
    const doneOn = readRows<{ id: number; done_on: unknown }>(file, "SELECT id, done_on FROM pdi_action ORDER BY id");
    expect(doneOn).toEqual(V11_ACTIONS.map(([id]) => ({ id, done_on: null })));
    expect(withoutDoneOn(after.rows.pdi_action ?? [])).toEqual(withoutDoneOn(before.rows.pdi_action ?? []));
    for (const [table, list] of Object.entries(before.rows)) {
      if (table === "pdi_action") continue;
      expect(after.rows[table], table).toEqual(list);
    }
  });

  it("Regra 1 · Abrir de novo não muda nada e não faz outra cópia", async () => {
    const file = createV11Database(dataDir);
    await open();
    const first = inspectDatabase(file);
    const copy = await open(new Date(2026, 11, 14, 11, 0, 0));
    expect(copy).toBeNull();
    expect(readdirSync(backupDir)).toEqual(["2026-12-14_100000"]);
    expect(inspectDatabase(file)).toEqual(first);
  });
});

describe("802 · Regra 1: a cópia antes falha, nada muda", () => {
  it("Se a pasta de cópias não pode receber a cópia, o banco da versão 11 fica intacto e a abertura lança erro", async () => {
    const file = createV11Database(dataDir);
    const before = inspectDatabase(file);
    // backupDir apontando para um arquivo comum: não dá para criar pasta dentro.
    const blocker = join(root, "nao-e-pasta");
    rmSync(blocker, { recursive: true, force: true });
    writeFileSync(blocker, "arquivo comum, não pasta");
    let failed = false;
    try {
      const { portfolio } = await openPortfolioForServer({ dataDir, backupDir: blocker, now: NOW });
      portfolio.close();
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
    const after = inspectDatabase(file);
    expect(after.userVersion).toBe(11);
    expect(columnsOf(file, "pdi_action")).not.toContain("done_on");
    expect(after.rows).toEqual(before.rows);
  });
});
