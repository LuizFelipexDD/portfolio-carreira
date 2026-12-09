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
}
