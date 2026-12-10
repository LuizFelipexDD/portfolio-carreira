// Apoio dos testes do 201 (R1 e "Como o Tester prova"): monta, numa pasta temporária, um banco igual ao do usuário
// no fim do M1 (versão 2). Usa só os arquivos 0001-delivery.sql e 0002-pdi.sql, nunca o código novo de migração.
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";

const MIGRATIONS = ["0001-delivery.sql", "0002-pdi.sql"].map(
  (name) => new URL(`../core/migrations/${name}`, import.meta.url),
);

/** Linhas gravadas na versão 2. A Entrega 3 está na Lixeira. */
export const V2_ROWS = {
  delivery: [
    ["2026-03-10", "Deploy do serviço de pagamentos", "2026-03-10T13:00:00.000Z", "2026-03-11T09:30:00.000Z", null],
    ["2026-07-01", "Mentoria de 2 pessoas novas", "2026-07-01T18:00:00.000Z", "2026-07-01T18:00:00.000Z", null],
    [
      "2026-08-15",
      "Na Lixeira desde o M1",
      "2026-08-15T12:00:00.000Z",
      "2026-11-20T12:00:00.000Z",
      "2026-11-20T12:00:00.000Z",
    ],
  ],
} as const;

/** Cria dataDir/portfolio.db na versão 2 com Entregas, um PDI com uma Ação e um item na Lixeira. */
export function createV2Database(dataDir: string): string {
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, "portfolio.db");
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  for (const sql of MIGRATIONS) db.exec(readFileSync(sql, "utf8"));
  db.pragma("user_version = 2");
  const insert = db.prepare(
    "INSERT INTO delivery (date, title, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?)",
  );
  for (const row of V2_ROWS.delivery) insert.run(...row);
  insertPdiWithAction(db);
  db.pragma("wal_checkpoint(TRUNCATE)");
  db.close();
  return file;
}

/** O PDI 1 já vem da 0002; ganha uma meta e uma Ação do PDI. */
function insertPdiWithAction(db: Database.Database) {
  db.prepare("UPDATE pdi SET short_goal = ?, updated_at = ? WHERE id = 1").run(
    "Liderar um projeto",
    "2026-09-01T12:00:00.000Z",
  );
  db.prepare(
    `INSERT INTO pdi_action (pdi_id, term, title, due_date, status, created_at, updated_at)
     VALUES (1, 'short', 'Estudar observabilidade', '2026-12-31', 'doing', '2026-09-01T12:00:00.000Z', '2026-09-01T12:00:00.000Z')`,
  ).run();
}

/** Retrato do banco, só leitura: versão, tabelas e todas as linhas das tabelas do M1. */
export function inspectV2(file: string) {
  const db = new Database(file, { readonly: true });
  try {
    const all = (table: string) => db.prepare(`SELECT * FROM ${table} ORDER BY id`).all();
    return {
      userVersion: db.pragma("user_version", { simple: true }) as number,
      tables: (
        db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]
      ).map((t) => t.name),
      delivery: all("delivery"),
      pdi: all("pdi"),
      pdi_action: all("pdi_action"),
    };
  } finally {
    db.close();
  }
}
