// Ticket 602 · Critério 6 e "Como o Tester prova" 1 (ADR 0007 e 0008): migração do `appraisal` sobre um banco da versão 6
// (fim do M5) com dados e Lixeira. Cópia antes com schemaVersion 6, linhas antigas idênticas, só tabela nova, nenhum
// ALTER/DROP/RENAME; cópia que falha: o banco não migra.
// O arquivo é 0008-appraisal.sql (ADR 0008). O ticket permite renumerar para 0007 se o 602 entrar antes do 601:
// o teste aceita 0007 ou 0008, e a versão esperada é CALCULADA pelos arquivos. Pasta temporária (.tmp/).
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabaseAtVersion, inspectDatabase, legacyRows } from "../testing/old-database.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { buildApp } from "./app.ts";

setSlowIoTimeout();

const MIGRATIONS_DIR = fileURLToPath(new URL("../core/migrations/", import.meta.url));
const PORT = 3622;
const NOW = new Date(2026, 11, 12, 11, 0, 0); // pasta 2026-12-12_110000
const files = () =>
  readdirSync(MIGRATIONS_DIR)
    .filter((n) => /^\d{4}-.*\.sql$/.test(n))
    .sort();
const LATEST = files().length;
let root: string;
let dataDir: string;
let backupDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-602-migration-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

/** Banco da versão 6 (M5): o da 5 + 0006 + Entrega ativa e na Lixeira, Resultado ligado. */
function createV6(): string {
  const file = createDatabaseAtVersion(dataDir, 5);
  const db = new Database(file);
  try {
    db.exec(readFileSync(join(MIGRATIONS_DIR, "0006-pdi-goal.sql"), "utf8"));
    db.pragma("user_version = 6");
    const stamp = "2026-11-02T12:00:00.000Z";
    const ins = db.prepare(
      "INSERT INTO delivery (date, title, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?)",
    );
    const d = ins.run("2026-11-01", "Entrega antiga", stamp, stamp, null).lastInsertRowid;
    ins.run("2026-10-01", "Entrega na Lixeira", stamp, stamp, "2026-11-30T12:00:00.000Z");
    const o = db
      .prepare("INSERT INTO outcome (date, description, metric, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
      .run("2026-11-03", "Resultado antigo", null, stamp, stamp).lastInsertRowid;
    db.prepare("INSERT INTO outcome_delivery (outcome_id, delivery_id) VALUES (?, ?)").run(o, d);
    db.pragma("wal_checkpoint(TRUNCATE)");
  } finally {
    db.close();
  }
  return file;
}

async function migrateWithServer() {
  await (await buildApp({ dataDir, port: PORT, backupDir, now: () => NOW })).close();
}

describe("602 · Migração do appraisal sobre um banco da versão 6", () => {
  it("Regra 1 · O arquivo é 0008-appraisal.sql (ou 0007 se renumerado), só aditivo: CREATE TABLE appraisal e índice", () => {
    const name = files().find((n) => /^000[78]-appraisal\.sql$/.test(n));
    expect(name, files().join(", ")).toBeDefined();
    const sql = readFileSync(join(MIGRATIONS_DIR, name ?? ""), "utf8").replace(/--.*$/gm, "");
    expect(sql).not.toMatch(/\b(ALTER|DROP|RENAME)\b|\bUPDATE\s+\w+\s+SET\b|\bDELETE\s+FROM\b|\bINSERT\b/i);
    expect(sql).toMatch(/CREATE TABLE\s+appraisal\b/i);
    for (const column of [
      "cycle",
      "period_start",
      "period_end",
      "grade",
      "strengths",
      "improvements",
      "summary",
      "created_at",
      "updated_at",
      "deleted_at",
    ]) {
      expect(sql, column).toMatch(new RegExp(`\\b${column}\\b`));
    }
    expect(sql).toMatch(/cycle\s+TEXT\s+NOT NULL/i);
    expect(sql).toMatch(/CREATE INDEX[^;]*\bappraisal\b/is);
    expect((sql.match(/CREATE TABLE/gi) ?? []).length).toBe(1); // nada nas tabelas antigas, só esta
  });

  it("Critério 6 · Cópia na 6, banco na última versão, linhas antigas idênticas e appraisal vazia", async () => {
    const dbFile = createV6();
    const before = inspectDatabase(dbFile);
    expect(before.userVersion).toBe(6);
    expect(before.tables).not.toContain("appraisal");

    await migrateWithServer();

    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(LATEST);
    expect(LATEST).toBeGreaterThanOrEqual(7);
    expect(after.tables).toContain("appraisal");
    expect(after.rows.appraisal).toEqual([]);
    for (const [table, rows] of Object.entries(before.rows)) expect(legacyRows(after.rows)[table], table).toEqual(rows);
    const db = new Database(dbFile, { readonly: true });
    try {
      expect(db.pragma("foreign_key_check")).toEqual([]);
    } finally {
      db.close();
    }

    const copies = readdirSync(backupDir);
    expect(copies).toEqual(["2026-12-12_110000"]);
    const copy = join(backupDir, copies[0] as string);
    expect(JSON.parse(readFileSync(join(copy, "manifest.json"), "utf8")).schemaVersion).toBe(6);
    const inCopy = inspectDatabase(join(copy, "portfolio.db"));
    expect(inCopy.userVersion).toBe(6);
    expect(inCopy.tables).not.toContain("appraisal");
    for (const [table, rows] of Object.entries(before.rows)) expect(inCopy.rows[table], table).toEqual(rows);
  });

  it("Critério 6 · Pela API: dados antigos iguais, sem Avaliação e lastAppraisal null", async () => {
    createV6();
    const app = await buildApp({ dataDir, port: PORT, backupDir, now: () => NOW });
    const h = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}` };
    try {
      const get = async (url: string) => (await app.inject({ method: "GET", url, headers: h })).json();
      const titles = (await get("/api/deliveries")).map((d: { title: string }) => d.title);
      expect(titles).toContain("Entrega antiga");
      expect(titles).not.toContain("Entrega na Lixeira");
      // M7 (702): o Resultado antigo entrou na Entrega ligada; a tela e a API de Resultados saíram.
      expect((await get("/api/deliveries")).find((d: { title: string }) => d.title === "Entrega antiga")?.result).toBe(
        "Resultado antigo",
      );
      expect(await get("/api/appraisals")).toEqual([]);
      expect((await get("/api/dashboard?year=2026")).lastAppraisal).toBeNull();
      const kinds = (await get("/api/trash")).map((i: { kind: string }) => i.kind);
      expect(kinds).toContain("delivery");
      expect(kinds).not.toContain("appraisal");
    } finally {
      await app.close();
    }
  });

  it("Cuidado · Com a cópia forçada a falhar, o servidor não migra e o banco continua na 6, sem appraisal", async () => {
    const dbFile = createV6();
    const before = inspectDatabase(dbFile);
    const blocked = join(root, "um-arquivo");
    writeFileSync(blocked, "não é pasta");
    await expect(buildApp({ dataDir, port: PORT, backupDir: blocked, now: () => NOW })).rejects.toThrow();
    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(6);
    expect(after.tables).not.toContain("appraisal");
    expect(after.rows).toEqual(before.rows);
  });

  it("Cuidado · userVersion é calculada: igual ao número de arquivos .sql, sem lacuna e sem número repetido", () => {
    const names = files();
    for (const [i, n] of names.entries()) expect(n.slice(0, 4), n).toBe(String(i + 1).padStart(4, "0"));
    expect(names.length).toBe(LATEST);
  });
});
