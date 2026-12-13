// Apoio dos testes do 702 (ADR 0011): banco da versão 6 (fim do M5) com Resultados em todos os casos da fusão.
// Montado só com as migrações 0001 a 0006, como o banco que o usuário tem hoje. Dados na pasta temporária (.tmp/).
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { createDatabaseAtVersion } from "./old-database.ts";

const MIGRATIONS_DIR = fileURLToPath(new URL("../core/migrations/", import.meta.url));
const STAMP = "2026-10-02T12:00:00.000Z";

/** 5000 letras visíveis com acento e emoji (cada emoji conta como 1 letra visível). */
const CYCLE = ["A", "ç", "ã", "o", " ", "😀", "é", " ", "✓"]; // 5000 posições: 5000 letras visíveis, termina em "A"
export const LONG_TEXT = `${Array.from({ length: 4999 }, (_, i) => CYCLE[i % CYCLE.length]).join("")}A`;
export const LONG_METRIC = "😀é".repeat(100);

export const V6 = {
  /** Entregas: A (1 Resultado), B (2, fora de ordem), C (o Resultado 4 também), D (na Lixeira). */
  deliveries: [
    { id: 1, date: "2026-03-01", title: "Entrega A", deletedAt: null },
    { id: 2, date: "2026-03-10", title: "Entrega B", deletedAt: null },
    { id: 3, date: "2026-03-20", title: "Entrega C", deletedAt: null },
    { id: 4, date: "2026-03-25", title: "Entrega na Lixeira", deletedAt: "2026-11-30T12:00:00.000Z" },
  ],
  outcomes: [
    { id: 1, date: "2026-04-01", description: "Cortou o tempo de deploy", metric: "-40%", links: [1], deletedAt: null },
    { id: 2, date: "2026-05-02", description: "Segundo resultado", metric: null, links: [2], deletedAt: null },
    {
      id: 3,
      date: "2026-04-02",
      description: "Primeiro resultado",
      metric: "10 clientes",
      links: [2],
      deletedAt: null,
    },
    {
      id: 4,
      date: "2026-06-01",
      description: "Reaproveitado nas duas",
      metric: "R$ 5 mil",
      links: [1, 3],
      deletedAt: null,
    },
    {
      id: 5,
      date: "2026-07-01",
      description: "Entrou numa Entrega da Lixeira",
      metric: "3 dias",
      links: [4],
      deletedAt: null,
    },
    { id: 6, date: "2026-08-01", description: "Sem entrega\nsegunda linha", metric: "99%", links: [], deletedAt: null },
    {
      id: 7,
      date: "2026-09-01",
      description: "Resultado na Lixeira",
      metric: "7 bugs",
      links: [1],
      deletedAt: "2026-11-30T12:00:00.000Z",
    },
    { id: 8, date: "2026-09-15", description: LONG_TEXT, metric: LONG_METRIC, links: [], deletedAt: null },
  ],
} as const;

/** Banco da versão 6 em dataDir/portfolio.db, com as Entregas e os Resultados de V6. Devolve o caminho do arquivo. */
export function createV6WithOutcomes(dataDir: string): string {
  const file = createDatabaseAtVersion(dataDir, 5);
  const db = new Database(file);
  try {
    const sixth = readdirSync(MIGRATIONS_DIR).find((n) => n.startsWith("0006-")) ?? "0006-ausente.sql";
    db.exec(readFileSync(`${MIGRATIONS_DIR}${sixth}`, "utf8"));
    db.pragma("user_version = 6");
    db.exec("DELETE FROM delivery"); // o banco 2 traz Entregas de exemplo; aqui só as do caso
    const delivery = db.prepare(
      "INSERT INTO delivery (id, date, title, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?)",
    );
    for (const d of V6.deliveries) delivery.run(d.id, d.date, d.title, STAMP, STAMP, d.deletedAt);
    const outcome = db.prepare(
      "INSERT INTO outcome (id, date, description, metric, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    );
    const link = db.prepare("INSERT INTO outcome_delivery (outcome_id, delivery_id) VALUES (?, ?)");
    for (const o of V6.outcomes) {
      outcome.run(
        o.id,
        o.date,
        o.description,
        o.metric,
        `2026-10-0${o.id}T12:00:00.000Z`,
        `2026-10-1${o.id}T12:00:00.000Z`,
        o.deletedAt,
      );
      for (const d of o.links) link.run(o.id, d);
    }
    db.pragma("wal_checkpoint(TRUNCATE)");
  } finally {
    db.close();
  }
  return file;
}
