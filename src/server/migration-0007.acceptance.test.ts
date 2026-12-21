// Ticket 601a · Critério 8 e "Como o Tester prova" 1 (ADR 0007 e 0008): migração 0007 sobre um banco da versão 6
// (fim do M5) com uma linha em cada tabela, Lixeira incluída. Cópia antes com schemaVersion 6, user_version vira 7,
// linhas antigas idênticas, só tabelas novas, nenhum ALTER/DROP/RENAME; cópia que falha: o banco fica na 6.
// userVersion esperada é CALCULADA pelos arquivos de migração (não um número fixo). Pasta temporária (.tmp/).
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
const PORT = 3612;
const NOW = new Date(2026, 11, 12, 10, 0, 0); // pasta 2026-12-12_100000
const LATEST = readdirSync(MIGRATIONS_DIR).filter((n) => /^\d{4}-.*\.sql$/.test(n)).length;
const NEW_TABLES = [
  "competency",
  "delivery_competency",
  "course_competency",
  "feedback_competency",
  "pdi_action_competency",
];
let root: string;
let dataDir: string;
let backupDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-601a-migration-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

/** Banco da versão 6: o da 5 (Entrega, Feedback, Curso, PDI) + 0006 + Objetivo, Resultado ligado e itens na Lixeira. */
function createV6(): string {
  const file = createDatabaseAtVersion(dataDir, 5);
  const db = new Database(file);
  try {
    db.exec(readFileSync(join(MIGRATIONS_DIR, "0006-pdi-goal.sql"), "utf8"));
    db.pragma("user_version = 6");
    const stamp = "2026-11-02T12:00:00.000Z";
    const d = db
      .prepare("INSERT INTO delivery (date, title, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?)")
      .run("2026-11-01", "Entrega antiga", stamp, stamp, null).lastInsertRowid;
    db.prepare("INSERT INTO delivery (date, title, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?)").run(
      "2026-10-01",
      "Entrega na Lixeira",
      stamp,
      stamp,
      "2026-11-30T12:00:00.000Z",
    );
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

describe("601a · Migração 0007 sobre um banco da versão 6", () => {
  it("Regra 1 · 0007-competency.sql é só aditiva: 5 tabelas novas, nenhum ALTER, DROP, RENAME, UPDATE ou DELETE", () => {
    const name = readdirSync(MIGRATIONS_DIR).find((n) => n.startsWith("0007-"));
    expect(name).toBe("0007-competency.sql");
    const sql = readFileSync(join(MIGRATIONS_DIR, name ?? ""), "utf8").replace(/--.*$/gm, "");
    expect(sql).not.toMatch(/\b(ALTER|DROP|RENAME)\b|\bUPDATE\s+\w+\s+SET\b|\bDELETE\s+FROM\b/i);
    for (const t of NEW_TABLES) expect(sql, t).toMatch(new RegExp(`CREATE TABLE\\s+${t}\\b`, "i"));
    expect(sql).toMatch(/CREATE UNIQUE INDEX[^;]*competency[^;]*name_key[^;]*WHERE\s+deleted_at\s+IS\s+NULL/is);
    expect((sql.match(/ON DELETE CASCADE/gi) ?? []).length).toBeGreaterThanOrEqual(8); // os dois lados das 4 ligações
  });

  it("Critério 8 · Cópia na 6, banco na última versão, linhas antigas idênticas e as tabelas novas vazias", async () => {
    const dbFile = createV6();
    const before = inspectDatabase(dbFile);
    expect(before.userVersion).toBe(6);
    for (const t of NEW_TABLES) expect(before.tables).not.toContain(t);

    await migrateWithServer();

    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(LATEST);
    expect(LATEST).toBeGreaterThanOrEqual(7);
    for (const [table, rows] of Object.entries(before.rows)) expect(legacyRows(after.rows)[table], table).toEqual(rows);
    for (const t of NEW_TABLES) {
      expect(after.tables, t).toContain(t);
      expect(after.rows[t], t).toEqual([]);
    }
    const db = new Database(dbFile, { readonly: true });
    try {
      expect(db.pragma("foreign_key_check")).toEqual([]);
    } finally {
      db.close();
    }

    const copies = readdirSync(backupDir);
    expect(copies).toEqual(["2026-12-12_100000"]);
    const copy = join(backupDir, copies[0] as string);
    expect(JSON.parse(readFileSync(join(copy, "manifest.json"), "utf8")).schemaVersion).toBe(6);
    const inCopy = inspectDatabase(join(copy, "portfolio.db"));
    expect(inCopy.userVersion).toBe(6);
    expect(inCopy.tables).not.toContain("competency");
    for (const [table, rows] of Object.entries(before.rows)) expect(inCopy.rows[table], table).toEqual(rows);
  });

  it("Critério 8 · Pela API: Entregas, Feedbacks, Cursos e a Lixeira continuam iguais e sem Competência", async () => {
    createV6();
    const app = await buildApp({ dataDir, port: PORT, backupDir, now: () => NOW });
    const h = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}` };
    try {
      const get = async (url: string) => (await app.inject({ method: "GET", url, headers: h })).json();
      const titles = (await get("/api/deliveries")).map((d: { title: string }) => d.title);
      expect(titles).toContain("Entrega antiga");
      expect(titles).not.toContain("Entrega na Lixeira");
      expect((await get("/api/feedbacks")).length).toBe(2);
      expect((await get("/api/courses")).length).toBe(2);
      // M7 (702): o Resultado antigo entrou na Entrega ligada; a tela e a API de Resultados saíram.
      expect((await get("/api/deliveries")).find((d: { title: string }) => d.title === "Entrega antiga")?.result).toBe(
        "Resultado antigo",
      );
      expect((await get("/api/competencies")).length).toBe(0);
      const kinds = (await get("/api/trash")).map((i: { kind: string }) => i.kind).sort();
      expect(kinds).toContain("delivery");
      expect(kinds).not.toContain("competency");
    } finally {
      await app.close();
    }
  });

  it("Cuidado · Com a cópia forçada a falhar, o servidor não migra e o banco fica na 6, sem competency", async () => {
    const dbFile = createV6();
    const before = inspectDatabase(dbFile);
    const blocked = join(root, "um-arquivo");
    writeFileSync(blocked, "não é pasta");
    await expect(buildApp({ dataDir, port: PORT, backupDir: blocked, now: () => NOW })).rejects.toThrow();
    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(6);
    expect(after.tables).not.toContain("competency");
    expect(after.rows).toEqual(before.rows);
  });

  it("Cuidado · userVersion é calculada: igual ao número de arquivos .sql, sem lacuna na numeração", () => {
    const names = readdirSync(MIGRATIONS_DIR)
      .filter((n) => n.endsWith(".sql"))
      .sort();
    for (const [i, n] of names.entries()) expect(n.slice(0, 4), n).toBe(String(i + 1).padStart(4, "0"));
    expect(names.length).toBe(LATEST);
  });
});
