import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";

const MIGRATIONS_DIR = new URL("./migrations/", import.meta.url);

type Migration = { version: number; name: string };

/** Arquivos NNNN-slug.sql, em ordem. */
function migrationFiles(): Migration[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{4}-.+\.sql$/.test(name))
    .sort()
    .map((name) => ({ version: Number(name.slice(0, 4)), name }));
}

const userVersion = (db: Database.Database) => db.pragma("user_version", { simple: true }) as number;

/** Versão do banco e a que este código espera. Banco mais novo que o código não tem pendência (ADR 0007). */
export type SchemaStatus = { current: number; latest: number; pending: boolean };

/** Versão mais nova que este código conhece (número da última migração). */
export const latestSchemaVersion = (): number => Math.max(0, ...migrationFiles().map((m) => m.version));

export function schemaStatus(db: Database.Database): SchemaStatus {
  const current = userVersion(db);
  const latest = Math.max(0, ...migrationFiles().map((m) => m.version));
  return { current, latest, pending: current < latest };
}

/** Abre dataDir/portfolio.db com as configurações do ADR 0002. Não migra: quem chama decide (ADR 0007). */
export function openDatabase(dataDir: string): Database.Database {
  mkdirSync(dataDir, { recursive: true });
  const db = new Database(join(dataDir, "portfolio.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("foreign_keys = ON");
  return db;
}

/**
 * Aplica as migrações pendentes. Cada arquivo roda numa transação IMMEDIATE que relê user_version lá dentro,
 * para dois processos nunca aplicarem o mesmo arquivo. Se um falhar, ele é desfeito inteiro e o erro sobe.
 */
export function migrate(db: Database.Database): void {
  for (const { version, name } of migrationFiles()) {
    if (version <= userVersion(db)) continue;
    const sql = readFileSync(new URL(name, MIGRATIONS_DIR), "utf8");
    db.transaction(() => {
      if (version <= userVersion(db)) return;
      db.exec(sql);
      db.pragma(`user_version = ${version}`);
    }).immediate();
  }
  repairOrphanActions(db);
}

export const NO_GOAL_TEXT = "Sem objetivo definido";

/**
 * Reparo da volta ao M2 (ticket 302): a imagem antiga grava Ações sem goal_id. Cada uma (ativa ou na Lixeira) vai
 * para o 1º Objetivo ativo do mesmo PDI e prazo (menor id); sem nenhum, nasce "Sem objetivo definido".
 * Idempotente: só toca em Ações com goal_id NULL e só muda essa coluna. Uma transação; sem órfãs, não escreve nada.
 */
function repairOrphanActions(db: Database.Database): void {
  if (userVersion(db) < 6) return;
  db.transaction(() => {
    const groups = db
      .prepare("SELECT DISTINCT pdi_id, term FROM pdi_action WHERE goal_id IS NULL ORDER BY pdi_id, term")
      .all() as { pdi_id: number; term: string }[];
    if (groups.length === 0) return;
    const firstActive = db.prepare(
      "SELECT id FROM pdi_goal WHERE pdi_id = ? AND term = ? AND deleted_at IS NULL ORDER BY id LIMIT 1",
    );
    const createGoal = db.prepare(
      "INSERT INTO pdi_goal (pdi_id, term, text, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, NULL)",
    );
    const link = db.prepare("UPDATE pdi_action SET goal_id = ? WHERE goal_id IS NULL AND pdi_id = ? AND term = ?");
    const now = new Date().toISOString();
    for (const { pdi_id, term } of groups) {
      const found = firstActive.get(pdi_id, term) as { id: number } | undefined;
      const goalId = found?.id ?? Number(createGoal.run(pdi_id, term, NO_GOAL_TEXT, now, now).lastInsertRowid);
      link.run(goalId, pdi_id, term);
    }
  }).immediate();
}
