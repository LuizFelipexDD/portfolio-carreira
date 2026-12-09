// Apoio dos testes do 102: monta, numa pasta temporária, um banco igual ao do usuário no M0 (versão 1).
// Usa só o arquivo 0001-delivery.sql, nunca o código novo de migração.
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";

const MIGRATION_0001 = new URL("../core/migrations/0001-delivery.sql", import.meta.url);

/** 3 Entregas com todos os campos preenchidos; a terceira está na Lixeira. */
export const V1_DELIVERIES = [
  {
    id: 1,
    date: "2026-03-10",
    title: "Deploy do serviço de pagamentos",
    what_was_done: "Migração para filas",
    value_delivered: "Menos falhas",
    challenges: "Janela curta",
    how_solved: "Feature flag",
    created_at: "2026-03-10T13:00:00.000Z",
    updated_at: "2026-03-11T09:30:00.000Z",
    deleted_at: null,
  },
  {
    id: 2,
    date: "2026-07-01",
    title: "Mentoria de 2 pessoas novas",
    what_was_done: null,
    value_delivered: null,
    challenges: null,
    how_solved: null,
    created_at: "2026-07-01T18:00:00.000Z",
    updated_at: "2026-07-01T18:00:00.000Z",
    deleted_at: null,
  },
  {
    id: 3,
    date: "2026-08-15",
    title: "Na Lixeira desde o M0",
    what_was_done: "Rascunho",
    value_delivered: null,
    challenges: null,
    how_solved: null,
    created_at: "2026-08-15T12:00:00.000Z",
    updated_at: "2026-11-20T12:00:00.000Z",
    deleted_at: "2026-11-20T12:00:00.000Z",
  },
] as const;

/** Cria dataDir/portfolio.db na versão 1 com V1_DELIVERIES e fecha o arquivo (sem WAL pendente). */
export function createV1Database(dataDir: string): string {
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, "portfolio.db");
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.exec(readFileSync(MIGRATION_0001, "utf8"));
  db.pragma("user_version = 1");
  const insert = db.prepare(
    `INSERT INTO delivery (id, date, title, what_was_done, value_delivered, challenges, how_solved, created_at, updated_at, deleted_at)
     VALUES (@id, @date, @title, @what_was_done, @value_delivered, @challenges, @how_solved, @created_at, @updated_at, @deleted_at)`,
  );
  for (const row of V1_DELIVERIES) insert.run(row);
  db.pragma("wal_checkpoint(TRUNCATE)");
  db.close();
  return file;
}

/** Retrato do banco, só leitura: versão, tabelas e todas as linhas de delivery. */
export function inspect(file: string) {
  const db = new Database(file, { readonly: true });
  try {
    return {
      userVersion: db.pragma("user_version", { simple: true }) as number,
      tables: (
        db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]
      ).map((t) => t.name),
      deliveries: db.prepare("SELECT * FROM delivery ORDER BY id").all(),
    };
  } finally {
    db.close();
  }
}
