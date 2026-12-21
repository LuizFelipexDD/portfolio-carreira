// Ticket 603a · Migração 0009-attachment.sql sobre um banco da versão 8 (fim do 602), escrita ANTES do código (ADR 0007 e 0009).
// Só aditiva, regras da tabela (um dono, um ativo por dono, CASCADE), cópia antes com schemaVersion 8 e linhas antigas iguais.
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
const PORT = 3603;
const NOW = new Date(2026, 11, 12, 11, 0, 0); // pasta 2026-12-12_110000
const files = () =>
  readdirSync(MIGRATIONS_DIR)
    .filter((n) => /^\d{4}-.*\.sql$/.test(n))
    .sort();
let root: string;
let dataDir: string;
let backupDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-603a-migration-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

/** Banco da versão 8: o da 5 + 0006, 0007 e 0008, com Curso e Avaliação ativos e na Lixeira. */
function createV8(): string {
  const file = createDatabaseAtVersion(dataDir, 5);
  const db = new Database(file);
  try {
    for (const n of ["0006", "0007", "0008"]) {
      const name = files().find((f) => f.startsWith(`${n}-`)) ?? "";
      db.exec(readFileSync(join(MIGRATIONS_DIR, name), "utf8"));
    }
    db.pragma("user_version = 8");
    const stamp = "2026-11-02T12:00:00.000Z";
    db.prepare("INSERT INTO appraisal (cycle, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?)").run(
      "2026.1",
      stamp,
      stamp,
      null,
    );
    db.prepare("INSERT INTO appraisal (cycle, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?)").run(
      "2025.2",
      stamp,
      stamp,
      "2026-11-30T12:00:00.000Z",
    );
    db.pragma("wal_checkpoint(TRUNCATE)");
  } finally {
    db.close();
  }
  return file;
}

describe("603a · Migração do attachment sobre um banco da versão 8", () => {
  it("Regra 1 · O arquivo 0009-attachment.sql é só aditivo: uma tabela, o índice único parcial e nada nas tabelas antigas", () => {
    const names = files();
    expect(names, names.join(", ")).toContain("0009-attachment.sql");
    const sql = readFileSync(join(MIGRATIONS_DIR, "0009-attachment.sql"), "utf8").replace(/--.*$/gm, "");
    expect(sql).not.toMatch(/\b(ALTER|DROP|RENAME)\b|\bUPDATE\s+\w+\s+SET\b|\bDELETE\s+FROM\b|\bINSERT\b/i);
    expect((sql.match(/CREATE TABLE/gi) ?? []).length).toBe(1);
    expect(sql).toMatch(/CREATE TABLE\s+attachment\b/i);
    for (const column of [
      "course_id",
      "appraisal_id",
      "stored_name",
      "original_name",
      "mime",
      "size",
      "sha256",
      "created_at",
      "deleted_at",
    ]) {
      expect(sql, column).toMatch(new RegExp(`\\b${column}\\b`));
    }
    expect(sql).toMatch(/ON DELETE CASCADE/i);
    expect(sql).toMatch(/CREATE UNIQUE INDEX[^;]*\battachment\b[^;]*WHERE[^;]*deleted_at\s+IS\s+NULL/is);
  });

  it("Regra 2 · A tabela exige exatamente um dono, aceita um anexo ativo por dono e apaga as linhas junto com o dono (CASCADE)", async () => {
    const dbFile = createV8();
    await (await buildApp({ dataDir, port: PORT, backupDir, now: () => NOW })).close();
    const db = new Database(dbFile);
    db.pragma("foreign_keys = ON");
    try {
      const course = db
        .prepare("INSERT INTO course (name, status, created_at, updated_at) VALUES ('C', 'in_progress', 'x', 'x')")
        .run().lastInsertRowid;
      const appraisal = db.prepare("SELECT id FROM appraisal WHERE deleted_at IS NULL").pluck().get() as number;
      const ins = db.prepare(
        "INSERT INTO attachment (course_id, appraisal_id, stored_name, original_name, mime, size, sha256, created_at, deleted_at) VALUES (?, ?, ?, 'a.pdf', 'application/pdf', 1, 'h', 'x', ?)",
      );
      expect(() => ins.run(course, appraisal, "um.pdf", null), "dois donos").toThrow();
      expect(() => ins.run(null, null, "dois.pdf", null), "nenhum dono").toThrow();
      ins.run(course, null, "tres.pdf", "2026-12-01T00:00:00.000Z"); // antigo (apagado) não conta
      ins.run(course, null, "quatro.pdf", null);
      expect(() => ins.run(course, null, "cinco.pdf", null), "dois ativos no mesmo Curso").toThrow();
      ins.run(null, appraisal, "seis.pdf", null);
      expect(() => ins.run(null, appraisal, "sete.pdf", null), "dois ativos na mesma Avaliação").toThrow();
      db.prepare("DELETE FROM course WHERE id = ?").run(course);
      expect(db.prepare("SELECT stored_name FROM attachment ORDER BY id").pluck().all()).toEqual(["seis.pdf"]);
      db.prepare("DELETE FROM appraisal WHERE id = ?").run(appraisal);
      expect(db.prepare("SELECT count(*) FROM attachment").pluck().get()).toBe(0);
    } finally {
      db.close();
    }
  });

  it("Critério · Cópia antes na versão 8, banco na 9, linhas antigas idênticas e attachment vazia", async () => {
    const dbFile = createV8();
    const before = inspectDatabase(dbFile);
    expect(before.userVersion).toBe(8);
    expect(before.tables).not.toContain("attachment");
    await (await buildApp({ dataDir, port: PORT, backupDir, now: () => NOW })).close();
    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(files().length);
    expect(after.userVersion).toBeGreaterThanOrEqual(9);
    expect(after.tables).toContain("attachment");
    expect(after.rows.attachment).toEqual([]);
    for (const [table, rows] of Object.entries(before.rows)) expect(legacyRows(after.rows)[table], table).toEqual(rows);
    const copies = readdirSync(backupDir);
    expect(copies).toEqual(["2026-12-12_110000"]);
    const copy = join(backupDir, copies[0] as string);
    expect(JSON.parse(readFileSync(join(copy, "manifest.json"), "utf8")).schemaVersion).toBe(8);
    const inCopy = inspectDatabase(join(copy, "portfolio.db"));
    expect(inCopy.userVersion).toBe(8);
    expect(inCopy.tables).not.toContain("attachment");
    for (const [table, rows] of Object.entries(before.rows)) expect(inCopy.rows[table], table).toEqual(rows);
  });

  it("Critério · Pela API: Curso e Avaliação antigos continuam, sem anexo, e abrir o anexo de um deles dá 404", async () => {
    createV8();
    const app = await buildApp({ dataDir, port: PORT, backupDir, now: () => NOW });
    const h = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}` };
    try {
      const appraisals = (await app.inject({ method: "GET", url: "/api/appraisals", headers: h })).json() as {
        id: number;
        cycle: string;
        attachment: unknown;
      }[];
      expect(appraisals.map((a) => a.cycle)).toContain("2026.1");
      expect(appraisals.every((a) => a.attachment === null)).toBe(true);
      expect(
        (await app.inject({ method: "GET", url: `/api/appraisals/${appraisals[0]?.id}/attachment`, headers: h }))
          .statusCode,
      ).toBe(404);
      const courses = (await app.inject({ method: "GET", url: "/api/courses", headers: h })).json() as {
        attachment: unknown;
      }[];
      expect(courses.every((c) => c.attachment === null)).toBe(true);
    } finally {
      await app.close();
    }
  });

  it("Cuidado · Com a cópia forçada a falhar, o servidor não migra e o banco continua na 8, sem attachment", async () => {
    const dbFile = createV8();
    const before = inspectDatabase(dbFile);
    const blocked = join(root, "um-arquivo");
    writeFileSync(blocked, "não é pasta");
    await expect(buildApp({ dataDir, port: PORT, backupDir: blocked, now: () => NOW })).rejects.toThrow();
    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(8);
    expect(after.tables).not.toContain("attachment");
    expect(after.rows).toEqual(before.rows);
  });

  it("Cuidado · A numeração não tem lacuna nem número repetido", () => {
    for (const [i, n] of files().entries()) expect(n.slice(0, 4), n).toBe(String(i + 1).padStart(4, "0"));
  });
});
