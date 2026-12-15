// Apoio dos testes do 802 (momento 1): monta, numa pasta temporária (.tmp/), um banco na versão 11 (fim do M7),
// só com os arquivos .sql de 0001 a 0011, nunca o código novo de migração. Tem Ações em todas as situações
// (Feita, A fazer, Em andamento, na Lixeira, debaixo de Objetivo na Lixeira) e Cursos com e sem data de conclusão.
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const MIGRATIONS_DIR = fileURLToPath(new URL("../core/migrations/", import.meta.url));
const STAMP = "2026-10-02T12:00:00.000Z";
const TRASHED = "2026-11-30T12:00:00.000Z";

/** Objetivos: [id, prazo, texto, deleted_at]. */
export const V11_GOALS = [
  [1, "short", "Liderar um projeto", null],
  [2, "medium", "Montar um sistema do zero", null],
  [3, "long", "Objetivo na Lixeira", TRASHED],
] as const;

/** Ações: [id, goal_id, prazo, título, prazo da Ação, situação, deleted_at]. */
export const V11_ACTIONS = [
  [1, 1, "short", "Fazer o curso de oratória", "2026-10-01", "done", null],
  [2, 1, "short", "Apresentar a retro do time", "2026-01-15", "todo", null],
  [3, 2, "medium", "Desenhar a arquitetura", "2027-06-30", "doing", null],
  [4, 1, "short", "Feita e na Lixeira", "2026-09-01", "done", TRASHED],
  [5, 3, "long", "Feita com o Objetivo na Lixeira", "2027-01-01", "done", TRASHED],
] as const;

/** Cursos: [id, nome, instituição, situação, concluído em, deleted_at]. */
export const V11_COURSES = [
  [1, "Kubernetes básico", "Curso livre", "completed", "2026-06-30", null],
  [2, "Excel avançado", null, "completed", null, null],
  [3, "Arquitetura de software", "Alura", "in_progress", null, null],
  [4, "Curso na Lixeira", "Udemy", "completed", "2026-07-10", TRASHED],
] as const;

const migrationFiles = (upTo: number) =>
  readdirSync(MIGRATIONS_DIR)
    .filter((n) => /^\d{4}-.+\.sql$/.test(n) && Number(n.slice(0, 4)) <= upTo)
    .sort();

/** Cria dataDir/portfolio.db na versão 11 com os dados acima. Devolve o caminho do arquivo. */
export function createV11Database(dataDir: string): string {
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, "portfolio.db");
  const db = new Database(file);
  try {
    const names = migrationFiles(11);
    if (names.length !== 11) throw new Error(`Faltam migrações até a 0011: achei ${names.join(", ")}.`);
    for (const name of names) db.exec(readFileSync(join(MIGRATIONS_DIR, name), "utf8"));
    db.pragma("user_version = 11");
    const goal = db.prepare(
      `INSERT INTO pdi_goal (id, pdi_id, term, text, created_at, updated_at, deleted_at)
       VALUES (?, 1, ?, ?, '${STAMP}', '${STAMP}', ?)`,
    );
    for (const row of V11_GOALS) goal.run(...row);
    const action = db.prepare(
      `INSERT INTO pdi_action (id, pdi_id, goal_id, term, title, due_date, status, created_at, updated_at, deleted_at)
       VALUES (?, 1, ?, ?, ?, ?, ?, '${STAMP}', '${STAMP}', ?)`,
    );
    for (const row of V11_ACTIONS) action.run(...row);
    const course = db.prepare(
      `INSERT INTO course (id, name, institution, status, completed_on, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, '${STAMP}', '${STAMP}', ?)`,
    );
    for (const row of V11_COURSES) course.run(...row);
    db.pragma("wal_checkpoint(TRUNCATE)");
  } finally {
    db.close();
  }
  return file;
}

/** Colunas de uma tabela, na ordem do banco. */
export function columnsOf(file: string, table: string): string[] {
  const db = new Database(file, { readonly: true });
  try {
    return (db.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map((c) => c.name);
  } finally {
    db.close();
  }
}

/** Linhas cruas de uma consulta, só leitura. */
export function readRows<T = Record<string, unknown>>(file: string, sql: string): T[] {
  const db = new Database(file, { readonly: true });
  try {
    return db.prepare(sql).all() as T[];
  } finally {
    db.close();
  }
}
