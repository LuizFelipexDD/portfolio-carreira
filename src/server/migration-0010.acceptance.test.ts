// Ticket 701 · Migração 0010-feedback-title.sql sobre um banco da versão 9 (fim do M6), escrita ANTES do código (ADR 0007).
// Só aditiva (uma coluna), Feedback antigo com título NULL e linhas antigas iguais, cópia antes com schemaVersion 9,
// repetir não muda nada, e a troca direta do banco 6 (M5) para a última versão num passo só. Pasta temporária (.tmp/).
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
const PORT = 3701;
const NOW = new Date(2026, 11, 12, 14, 0, 0); // pasta 2026-12-12_140000
const files = () =>
  readdirSync(MIGRATIONS_DIR)
    .filter((n) => /^\d{4}-.*\.sql$/.test(n))
    .sort();
const migrationFile = (prefix: string) => files().find((f) => f.startsWith(`${prefix}-`)) ?? `${prefix}-ausente.sql`;
let root: string;
let dataDir: string;
let backupDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-701-migration-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

/** Banco da versão 9: o da 5 + 0006 a 0009, com Feedbacks (um na Lixeira) e um deles com Competência. */
function createV9(): string {
  const file = createDatabaseAtVersion(dataDir, 5);
  const db = new Database(file);
  try {
    for (const n of ["0006", "0007", "0008", "0009"])
      db.exec(readFileSync(join(MIGRATIONS_DIR, migrationFile(n)), "utf8"));
    db.pragma("user_version = 9");
    const stamp = "2026-11-02T12:00:00.000Z";
    const competency = db
      .prepare(
        "INSERT INTO competency (name, name_key, type, created_at, updated_at) VALUES ('Comunicação', 'comunicacao', 'behavioral', ?, ?)",
      )
      .run(stamp, stamp).lastInsertRowid;
    const feedbackId = db.prepare("SELECT id FROM feedback WHERE deleted_at IS NULL ORDER BY id LIMIT 1").pluck().get();
    db.prepare("INSERT INTO feedback_competency (feedback_id, competency_id) VALUES (?, ?)").run(
      feedbackId,
      competency,
    );
    db.pragma("wal_checkpoint(TRUNCATE)");
  } finally {
    db.close();
  }
  return file;
}

/** Banco da versão 6 (fim do M5): o da 5 + 0006, com um Feedback ativo, um na Lixeira e uma Entrega. */
function createV6(): string {
  const file = createDatabaseAtVersion(dataDir, 5);
  const db = new Database(file);
  try {
    db.exec(readFileSync(join(MIGRATIONS_DIR, migrationFile("0006")), "utf8"));
    db.pragma("user_version = 6");
    db.pragma("wal_checkpoint(TRUNCATE)");
  } finally {
    db.close();
  }
  return file;
}

const open = async () => (await buildApp({ dataDir, port: PORT, backupDir, now: () => NOW })).close();

describe("701 · Migração do título do Feedback sobre um banco da versão 9", () => {
  it("Regra 1 · O arquivo 0010-feedback-title.sql só acrescenta uma coluna: nenhum DROP, UPDATE, DELETE, INSERT ou RENAME", () => {
    expect(files(), files().join(", ")).toContain("0010-feedback-title.sql");
    const sql = readFileSync(join(MIGRATIONS_DIR, "0010-feedback-title.sql"), "utf8").replace(/--.*$/gm, "");
    expect(sql).not.toMatch(
      /\b(DROP|RENAME)\b|\bUPDATE\s+\w+\s+SET\b|\bDELETE\s+FROM\b|\bINSERT\b|\bCREATE\s+TABLE\b/i,
    );
    expect((sql.match(/\bALTER\s+TABLE\b/gi) ?? []).length).toBe(1);
    expect(sql).toMatch(/ALTER\s+TABLE\s+feedback\s+ADD\s+COLUMN\s+title\s+TEXT\s*;/i);
    expect(sql, "a coluna aceita NULL (sem NOT NULL nem DEFAULT)").not.toMatch(/NOT\s+NULL|DEFAULT/i);
  });

  it("Critério 2 · Cópia na versão 9, banco na última, Feedback antigo com título NULL e todo o resto idêntico", async () => {
    const dbFile = createV9();
    const before = inspectDatabase(dbFile);
    expect(before.userVersion).toBe(9);
    expect(Object.keys((before.rows.feedback?.[0] ?? {}) as object)).not.toContain("title");

    await open();

    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(files().length);
    expect(after.userVersion).toBeGreaterThanOrEqual(10);
    const feedbacks = after.rows.feedback as Array<Record<string, unknown>>;
    expect(feedbacks).toHaveLength(3); // nenhum sumiu, nem o da Lixeira
    for (const row of feedbacks) expect(row.title, `feedback ${row.id}`).toBeNull(); // nada inventado
    for (const [table, rows] of Object.entries(before.rows)) expect(legacyRows(after.rows)[table], table).toEqual(rows);
    expect(after.rows.feedback_competency).toEqual(before.rows.feedback_competency);

    const copies = readdirSync(backupDir);
    expect(copies).toEqual(["2026-12-12_140000"]);
    const copy = join(backupDir, copies[0] as string);
    expect(JSON.parse(readFileSync(join(copy, "manifest.json"), "utf8")).schemaVersion).toBe(9);
    const inCopy = inspectDatabase(join(copy, "portfolio.db"));
    expect(inCopy.userVersion).toBe(9);
    for (const [table, rows] of Object.entries(before.rows)) expect(inCopy.rows[table], table).toEqual(rows);
  });

  it("Regra 2 · Abrir de novo não muda nada: a versão, os Feedbacks e os títulos ficam iguais", async () => {
    const dbFile = createV9();
    await open();
    const first = inspectDatabase(dbFile);
    await open();
    const second = inspectDatabase(dbFile);
    expect(second.userVersion).toBe(first.userVersion);
    expect(second.rows.feedback).toEqual(first.rows.feedback);
    expect(second.rows.delivery).toEqual(first.rows.delivery);
  });

  it("Critério 2 · Pela API: o Feedback antigo volta sem a chave 'title' preenchida e o Feedback com Competência continua ligado", async () => {
    createV9();
    const app = await buildApp({ dataDir, port: PORT, backupDir, now: () => NOW });
    const h = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };
    try {
      const list = (await app.inject({ method: "GET", url: "/api/feedbacks", headers: h })).json() as Array<
        Record<string, unknown>
      >;
      expect(list).toHaveLength(2); // o da Lixeira não aparece
      for (const f of list) expect(f.title ?? null, String(f.id)).toBeNull();
      expect(list.some((f) => (f.competencies as string[]).includes("Comunicação"))).toBe(true);
      const dash = (await app.inject({ method: "GET", url: "/api/dashboard?year=2026", headers: h })).json() as {
        recentFeedbacks: Array<Record<string, unknown>>;
      };
      for (const f of dash.recentFeedbacks) expect(f.title ?? null).toBeNull();
      // Criar com título depois da migração funciona.
      const created = await app.inject({
        method: "POST",
        url: "/api/feedbacks",
        headers: h,
        payload: JSON.stringify({ date: "2026-12-12", said: "Boa apresentação", title: "Apresentação do trimestre" }),
      });
      expect(created.statusCode).toBe(201);
      expect(created.json()).toMatchObject({ title: "Apresentação do trimestre" });
    } finally {
      await app.close();
    }
  });

  it("Cuidado · Com a cópia forçada a falhar, o servidor não migra: o banco continua na 9, sem a coluna title", async () => {
    const dbFile = createV9();
    const before = inspectDatabase(dbFile);
    const blocked = join(root, "um-arquivo");
    writeFileSync(blocked, "não é pasta");
    const attempt = await buildApp({ dataDir, port: PORT, backupDir: blocked, now: () => NOW }).then(
      (app) => ({ app }),
      (error: unknown) => ({ error }),
    );
    if ("app" in attempt) await attempt.app.close();
    expect("error" in attempt, "o servidor devia recusar abrir sem a cópia").toBe(true);
    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(9);
    expect(after.rows).toEqual(before.rows);
    expect(Object.keys((after.rows.feedback?.[0] ?? {}) as object)).not.toContain("title");
  });

  it("Troca real · Do banco 6 (M5) direto para a última versão num passo só: cópia com schemaVersion 6 e Feedbacks antigos sem título", async () => {
    const dbFile = createV6();
    const before = inspectDatabase(dbFile);
    expect(before.userVersion).toBe(6);
    await open();
    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(files().length);
    expect((after.rows.feedback as Array<Record<string, unknown>>).map((f) => f.title)).toEqual([null, null, null]);
    expect(legacyRows(after.rows).feedback).toEqual(before.rows.feedback);
    const copies = readdirSync(backupDir);
    expect(copies).toEqual(["2026-12-12_140000"]);
    expect(JSON.parse(readFileSync(join(backupDir, copies[0] as string, "manifest.json"), "utf8")).schemaVersion).toBe(
      6,
    );
  });
});
