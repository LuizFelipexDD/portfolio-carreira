// Apoio dos testes do M2 (202 e 203, "Como o Tester prova"): monta, numa pasta temporária, um banco de uma versão
// antiga com dados de todos os tipos daquela versão. Usa só os arquivos .sql de 0001 até a versão pedida, nunca o
// código novo de migração. Parte do banco da versão 2 do 201 (v2-database.ts) e só acrescenta.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { createV2Database } from "./v2-database.ts";

const MIGRATIONS_DIR = fileURLToPath(new URL("../core/migrations/", import.meta.url));

/** Linhas gravadas nas versões 3 (Feedback) e 4 (Curso). Cada tipo tem um item na Lixeira. */
export const OLD_ROWS = {
  feedback: [
    ["2026-10-02", "Ana (gestora)", "one_on_one", "Ótima condução da retro", "praise", null],
    ["2026-11-05", null, null, "Pode falar mais devagar", "improvement", null],
    ["2026-09-01", "Bia", "informal", "Na Lixeira desde o 201", "praise", "2026-11-30T12:00:00.000Z"],
  ],
  course: [
    ["Arquitetura de software", "Alura", "in_progress", null, 40, null, null],
    ["Kubernetes básico", "Curso livre", "completed", "2026-06-30", 12, "Pods e deploys", null],
    ["Excel avançado", null, "completed", "2026-02-10", null, null, "2026-11-30T12:00:00.000Z"],
  ],
} as const;

function migrationFile(version: number): string {
  const prefix = String(version).padStart(4, "0");
  const name = readdirSync(MIGRATIONS_DIR).find((n) => n.startsWith(`${prefix}-`) && n.endsWith(".sql"));
  if (!name) throw new Error(`Falta a migração ${prefix}-*.sql: sem ela não há banco da versão ${version}.`);
  return `${MIGRATIONS_DIR}${name}`;
}

/** Cria dataDir/portfolio.db na versão pedida (2, 3 ou 4) com dados de todos os tipos dessa versão. */
export function createDatabaseAtVersion(dataDir: string, version: 2 | 3 | 4): string {
  const file = createV2Database(dataDir);
  if (version === 2) return file;
  const db = new Database(file);
  try {
    for (let v = 3; v <= version; v++) db.exec(readFileSync(migrationFile(v), "utf8"));
    db.pragma(`user_version = ${version}`);
    const stamp = "2026-10-02T12:00:00.000Z";
    if (version >= 3) {
      const insert = db.prepare(
        `INSERT INTO feedback (date, giver, context, said, type, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, '${stamp}', '${stamp}', ?)`,
      );
      for (const row of OLD_ROWS.feedback) insert.run(...row);
    }
    if (version >= 4) {
      const insert = db.prepare(
        `INSERT INTO course (name, institution, status, completed_on, hours, learned, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, '${stamp}', '${stamp}', ?)`,
      );
      for (const row of OLD_ROWS.course) insert.run(...row);
    }
    db.pragma("wal_checkpoint(TRUNCATE)");
  } finally {
    db.close();
  }
  return file;
}

/** Retrato do banco, só leitura: versão, tabelas e todas as linhas de cada tabela que existir. */
export function inspectDatabase(file: string) {
  if (!existsSync(file)) throw new Error(`Banco não encontrado: ${file}`);
  const db = new Database(file, { readonly: true });
  try {
    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]
    ).map((t) => t.name);
    const rows: Record<string, unknown[]> = {};
    for (const table of tables) {
      if (table.startsWith("sqlite_")) continue;
      // Ordem estável sem depender de rowid (tabela de ligação pode não ter).
      rows[table] = db
        .prepare(`SELECT * FROM "${table}"`)
        .all()
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    }
    return { userVersion: db.pragma("user_version", { simple: true }) as number, tables, rows };
  } finally {
    db.close();
  }
}
