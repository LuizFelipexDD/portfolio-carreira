// Ticket 606 (Restaurar uma cópia de segurança), momento 1: testes antes do código.
// Contrato assumido (docs/specs/tests/606.md): node src/cli/restore.ts <pasta-da-cópia>, com DATA_DIR e BACKUP_DIR
// do ambiente (como o backup.ts). Sucesso: saída 0. Recusa ou falha: saída 1 e mensagem em português no stderr.
// Tudo roda em pastas temporárias dentro de .tmp/ (vitest.config.ts); nunca no volume, no backups/ nem no Docker reais.
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio, openPortfolioForServer } from "../core/index.ts";
import {
  createDatabaseAtVersion,
  inspectDatabase,
  LATEST_SCHEMA_VERSION,
  legacyRows,
} from "../testing/old-database.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";

setSlowIoTimeout();

const CLI_RESTORE = fileURLToPath(new URL("./restore.ts", import.meta.url));
const PROJECT_BACKUPS = fileURLToPath(new URL("../../backups", import.meta.url));

let root: string;
let dataDir: string; // estado atual (o que será substituído)
let backupDir: string; // BACKUP_DIR
let copyDir: string; // a cópia a restaurar

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-606-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
  copyDir = join(root, "copia");
  mkdirSync(backupDir, { recursive: true });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

function runRestore(args: string[]): Promise<{ code: number | null; out: string; err: string }> {
  return new Promise((resolve, reject) => {
    const env: NodeJS.ProcessEnv = { ...process.env, DATA_DIR: dataDir, BACKUP_DIR: backupDir };
    const child = spawn(process.execPath, [CLI_RESTORE, ...args], { cwd: root, env });
    let out = "";
    let err = "";
    child.stdout.on("data", (c) => {
      out += c;
    });
    child.stderr.on("data", (c) => {
      err += c;
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve({ code, out: out.trim(), err: err.trim() }));
  });
}

/** Estado atual: banco da versão 5 já migrado ao mais novo, e anexos próprios (que a cópia não tem). */
function makeCurrentState(): void {
  createDatabaseAtVersion(dataDir, 5);
  openPortfolio({ dataDir, migration: "apply" }).close();
  mkdirSync(join(dataDir, "attachments"), { recursive: true });
  writeFileSync(join(dataDir, "attachments", "99.pdf"), "anexo do estado atual");
}

/** Cópia válida: banco da versão 4 migrado ao mais novo (diferente do atual), anexos e manifest, montados na mão. */
function makeValidCopy(dir = copyDir): void {
  const src = join(root, "origem");
  createDatabaseAtVersion(src, 4);
  openPortfolio({ dataDir: src, migration: "apply" }).close();
  mkdirSync(join(dir, "attachments"), { recursive: true });
  cpSync(join(src, "portfolio.db"), join(dir, "portfolio.db"));
  writeFileSync(join(dir, "attachments", "1.pdf"), Buffer.from([0x25, 0x50, 0x44, 0x46, 0x00, 0xff]));
  writeFileSync(join(dir, "attachments", "2.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({ createdAt: "2026-12-01T10:00:00.000Z", schemaVersion: LATEST_SCHEMA_VERSION, counts: {} }),
  );
}

/** Retrato do que não pode mudar numa recusa: banco e anexos atuais, e a pasta de cópias. */
function snapshotCurrent() {
  const attachments = join(dataDir, "attachments");
  return {
    db: inspectDatabase(join(dataDir, "portfolio.db")),
    files: existsSync(attachments)
      ? readdirSync(attachments)
          .sort()
          .map((n) => [n, readFileSync(join(attachments, n)).toString("hex")])
      : [],
    backups: readdirSync(backupDir).sort(),
  };
}

const expectRefused = (r: { code: number | null; out: string; err: string }) => {
  expect(r.code).toBe(1);
  expect(r.err).not.toMatch(/Cannot find module|ERR_MODULE_NOT_FOUND/); // falha do comando, não de comando ausente
  expect(r.err).toMatch(/cópia|backup|restaur/i);
  expect(r.err).toMatch(/[ãáéíóúç]|não/i); // texto em português
};

describe("606 · restaurar uma cópia (critério 1: banco e anexos voltam)", () => {
  it("uma pasta de cópia válida devolve o banco e os anexos exatamente como estão na cópia", async () => {
    makeCurrentState();
    makeValidCopy();
    const expected = inspectDatabase(join(copyDir, "portfolio.db"));
    expect(inspectDatabase(join(dataDir, "portfolio.db")).rows).not.toEqual(expected.rows);

    const r = await runRestore([copyDir]);

    expect(r.code, r.err).toBe(0);
    const after = inspectDatabase(join(dataDir, "portfolio.db"));
    expect(after.userVersion).toBe(LATEST_SCHEMA_VERSION);
    expect(after.rows).toEqual(expected.rows);
    const att = join(dataDir, "attachments");
    expect(readFileSync(join(att, "1.pdf"))).toEqual(readFileSync(join(copyDir, "attachments", "1.pdf")));
    expect(readFileSync(join(att, "2.png"))).toEqual(readFileSync(join(copyDir, "attachments", "2.png")));
    expect(existsSync(join(att, "99.pdf"))).toBe(false); // anexo que não estava na cópia não sobra
  });

  it("o banco restaurado é consistente e a pasta da cópia não é alterada", async () => {
    makeCurrentState();
    makeValidCopy();
    const before = readFileSync(join(copyDir, "portfolio.db"));

    expect((await runRestore([copyDir])).code).toBe(0);

    const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
    try {
      expect(db.pragma("foreign_key_check")).toEqual([]);
      expect(db.pragma("integrity_check", { simple: true })).toBe("ok");
    } finally {
      db.close();
    }
    expect(readFileSync(join(copyDir, "portfolio.db"))).toEqual(before);
    expect(readdirSync(join(copyDir, "attachments")).sort()).toEqual(["1.pdf", "2.png"]);
  });

  it("restaura também numa pasta de dados que ainda não existe (volume novo)", async () => {
    makeValidCopy();
    expect(existsSync(dataDir)).toBe(false);

    const r = await runRestore([copyDir]);

    expect(r.code, r.err).toBe(0);
    expect(inspectDatabase(join(dataDir, "portfolio.db")).rows).toEqual(
      inspectDatabase(join(copyDir, "portfolio.db")).rows,
    );
    expect(existsSync(join(dataDir, "attachments", "1.pdf"))).toBe(true);
  });
});

describe("606 · cópia do estado atual antes de substituir (critério 2 e riscos)", () => {
  it("antes de substituir, grava uma cópia nova do estado atual em BACKUP_DIR, com banco e anexos de antes", async () => {
    makeCurrentState();
    makeValidCopy();
    const current = inspectDatabase(join(dataDir, "portfolio.db"));
    expect(readdirSync(backupDir)).toEqual([]);

    expect((await runRestore([copyDir])).code).toBe(0);

    const made = readdirSync(backupDir).filter((n) => /^\d{4}-\d{2}-\d{2}_\d{6}(-\d+)?$/.test(n));
    expect(made).toHaveLength(1);
    const pre = join(backupDir, made[0] as string);
    expect(inspectDatabase(join(pre, "portfolio.db")).rows).toEqual(current.rows);
    expect(JSON.parse(readFileSync(join(pre, "manifest.json"), "utf8")).schemaVersion).toBe(LATEST_SCHEMA_VERSION);
    // Nada se perde: o anexo do estado atual está na cópia (em attachments/ da pasta de cópia).
    expect(readFileSync(join(pre, "attachments", "99.pdf"), "utf8")).toBe("anexo do estado atual");
  });

  it("a cópia de segurança do estado atual é uma cópia válida: restaurá-la desfaz o restaurar", async () => {
    makeCurrentState();
    makeValidCopy();
    const current = inspectDatabase(join(dataDir, "portfolio.db"));
    expect((await runRestore([copyDir])).code).toBe(0);
    const pre = join(backupDir, readdirSync(backupDir)[0] as string);

    const back = await runRestore([pre]);

    expect(back.code, back.err).toBe(0);
    expect(inspectDatabase(join(dataDir, "portfolio.db")).rows).toEqual(current.rows);
  });

  it("não usa DROP: a cópia de antes existe mesmo quando a restauração é recusada logo depois (sem sobras)", async () => {
    makeCurrentState();
    mkdirSync(copyDir, { recursive: true }); // pasta vazia: recusada
    const before = snapshotCurrent();

    expectRefused(await runRestore([copyDir]));

    expect(snapshotCurrent()).toEqual(before);
  });
});

describe("606 · pasta que não é uma cópia, ou de versão mais nova (critério 3: recusa sem mudar nada)", () => {
  const cases: [string, (dir: string) => void][] = [
    ["pasta vazia", (dir) => mkdirSync(dir, { recursive: true })],
    ["pasta que não existe", () => {}],
    [
      "sem portfolio.db",
      (dir) => {
        makeValidCopy(dir);
        rmSync(join(dir, "portfolio.db"));
      },
    ],
    [
      "sem manifest.json",
      (dir) => {
        makeValidCopy(dir);
        rmSync(join(dir, "manifest.json"));
      },
    ],
    [
      "manifest.json que não é JSON",
      (dir) => {
        makeValidCopy(dir);
        writeFileSync(join(dir, "manifest.json"), "isto não é json {");
      },
    ],
    [
      "portfolio.db que não é um banco",
      (dir) => {
        makeValidCopy(dir);
        writeFileSync(join(dir, "portfolio.db"), "texto qualquer, não é SQLite");
      },
    ],
  ];

  for (const [name, build] of cases) {
    it(`recusa em português e não muda nada: ${name}`, async () => {
      makeCurrentState();
      build(copyDir);
      const before = snapshotCurrent();

      expectRefused(await runRestore([copyDir]));

      expect(snapshotCurrent()).toEqual(before);
    });
  }

  it("sem informar a pasta, recusa com mensagem de uso em português e não muda nada", async () => {
    makeCurrentState();
    const before = snapshotCurrent();

    expectRefused(await runRestore([]));

    expect(snapshotCurrent()).toEqual(before);
  });

  it("banco da cópia com versão mais nova que a do programa: recusa e diz isso, sem mudar nada", async () => {
    makeCurrentState();
    makeValidCopy();
    const db = new Database(join(copyDir, "portfolio.db"));
    db.pragma(`user_version = ${LATEST_SCHEMA_VERSION + 1}`);
    db.close();
    writeFileSync(
      join(copyDir, "manifest.json"),
      JSON.stringify({ createdAt: "2026-12-01T10:00:00.000Z", schemaVersion: LATEST_SCHEMA_VERSION + 1, counts: {} }),
    );
    const before = snapshotCurrent();

    const r = await runRestore([copyDir]);

    expectRefused(r);
    expect(r.err).toMatch(/mais nov|atualiz|vers/i);
    expect(snapshotCurrent()).toEqual(before);
  });

  it("só o manifest diz versão mais nova (banco ainda na versão certa): recusa e não muda nada", async () => {
    makeCurrentState();
    makeValidCopy();
    writeFileSync(
      join(copyDir, "manifest.json"),
      JSON.stringify({ createdAt: "2026-12-01T10:00:00.000Z", schemaVersion: LATEST_SCHEMA_VERSION + 1, counts: {} }),
    );
    const before = snapshotCurrent();

    expectRefused(await runRestore([copyDir]));

    expect(snapshotCurrent()).toEqual(before);
  });
});

describe("606 · depois de restaurar o programa abre normalmente (critério 4)", () => {
  it("cópia mais antiga (versão 5): ao abrir como o servidor, migra, mantém os dados e copia antes com a versão antiga", async () => {
    makeCurrentState();
    const older = join(root, "origem-antiga");
    createDatabaseAtVersion(older, 5);
    mkdirSync(copyDir, { recursive: true });
    cpSync(join(older, "portfolio.db"), join(copyDir, "portfolio.db"));
    writeFileSync(
      join(copyDir, "manifest.json"),
      JSON.stringify({ createdAt: "2026-10-02T12:00:00.000Z", schemaVersion: 5, counts: {} }),
    );
    const oldRows = inspectDatabase(join(copyDir, "portfolio.db")).rows;

    const r = await runRestore([copyDir]);
    expect(r.code, r.err).toBe(0);
    expect(inspectDatabase(join(dataDir, "portfolio.db")).userVersion).toBe(5); // restaurar não migra sozinho

    const preRestore = new Set(readdirSync(backupDir));
    const { portfolio, preMigrationBackup } = await openPortfolioForServer({ dataDir, backupDir, now: new Date() });
    portfolio.close();

    expect(preMigrationBackup).not.toBeNull();
    expect(readdirSync(backupDir).filter((n) => !preRestore.has(n))).toHaveLength(1);
    const migrated = inspectDatabase(join(dataDir, "portfolio.db"));
    expect(migrated.userVersion).toBe(LATEST_SCHEMA_VERSION);
    for (const table of ["feedback", "course", "pdi"]) {
      expect(legacyRows(migrated.rows)[table]).toEqual(oldRows[table]); // M7: sem as colunas novas
    }
    const premig = JSON.parse(
      readFileSync(join(backupDir, preMigrationBackup?.name as string, "manifest.json"), "utf8"),
    );
    expect(premig.schemaVersion).toBe(5);
  });

  it("cópia na versão atual: o servidor abre sem migrar e sem cópia extra", async () => {
    makeCurrentState();
    makeValidCopy();
    expect((await runRestore([copyDir])).code).toBe(0);
    const names = readdirSync(backupDir);

    const { portfolio, preMigrationBackup } = await openPortfolioForServer({ dataDir, backupDir, now: new Date() });
    portfolio.close();

    expect(preMigrationBackup).toBeNull();
    expect(readdirSync(backupDir)).toEqual(names);
  });
});

describe("606 · segurança (riscos e cuidados)", () => {
  it("não toca na pasta backups/ do projeto (a dos backups reais)", async () => {
    const list = () => (existsSync(PROJECT_BACKUPS) ? readdirSync(PROJECT_BACKUPS).sort() : null);
    const before = list();
    makeCurrentState();
    makeValidCopy();

    expect((await runRestore([copyDir])).code).toBe(0);
    expect((await runRestore([join(root, "nao-existe")])).code).toBe(1);

    expect(list()).toEqual(before);
  });

  it("sem BACKUP_DIR, a cópia do estado atual vai para <DATA_DIR>/backups, nunca para ./backups", async () => {
    makeCurrentState();
    makeValidCopy();
    const env: NodeJS.ProcessEnv = { ...process.env, DATA_DIR: dataDir };
    delete env.BACKUP_DIR;
    const code = await new Promise<number | null>((resolve, reject) => {
      const child = spawn(process.execPath, [CLI_RESTORE, copyDir], { cwd: root, env });
      child.on("error", reject);
      child.on("exit", resolve);
    });

    expect(code).toBe(0);
    expect(readdirSync(join(dataDir, "backups")).length).toBeGreaterThanOrEqual(1);
    expect(existsSync(join(root, "backups", "portfolio.db"))).toBe(false);
    expect(readdirSync(backupDir)).toEqual([]);
  });
});
