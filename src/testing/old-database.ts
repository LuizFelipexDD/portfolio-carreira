// Apoio dos testes do M2 (202 e 203, "Como o Tester prova"): monta, numa pasta temporária, um banco de uma versão
// antiga com dados de todos os tipos daquela versão. Usa só os arquivos .sql de 0001 até a versão pedida, nunca o
// código novo de migração. Parte do banco da versão 2 do 201 (v2-database.ts) e só acrescenta.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { createV2Database } from "./v2-database.ts";

const MIGRATIONS_DIR = fileURLToPath(new URL("../core/migrations/", import.meta.url));

/** 601a: versão mais nova do banco, calculada pelos arquivos de migração (não um número fixo). */
export const LATEST_SCHEMA_VERSION = readdirSync(MIGRATIONS_DIR).filter((n) => /^\d{4}-.+\.sql$/.test(n)).length;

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

/**
 * PDI da versão 5 (ticket 302, "Como o Tester prova"). Curto: texto e Ações (a "Estudar observabilidade" da
 * versão 2, 1 Feita, 1 atrasada, 1 na Lixeira). Médio: sem texto e com 1 Ação. Longo: texto e sem Ações.
 * Variante "spaces": Médio só com espaços (e 1 Ação) e Longo só com espaços (sem Ações).
 */
export const V5_PDI = {
  shortGoal: "Liderar um projeto",
  longGoal: "Chegar a Staff",
  updatedAt: "2026-11-01T12:00:00.000Z",
  actions: [
    ["short", "Fazer o curso de oratória", "2026-10-01", "done", null],
    ["short", "Apresentar a retro do time", "2026-01-15", "todo", null],
    ["short", "Ler sobre SRE", "2026-12-20", "todo", "2026-11-30T12:00:00.000Z"],
    ["medium", "Montar um sistema do zero", "2027-06-30", "doing", null],
  ],
} as const;

function fillPdiV5(db: Database.Database, variant: "plain" | "spaces") {
  const medium = variant === "spaces" ? "   " : null;
  const long = variant === "spaces" ? "  " : V5_PDI.longGoal;
  db.prepare("UPDATE pdi SET short_goal = ?, medium_goal = ?, long_goal = ?, updated_at = ? WHERE id = 1").run(
    V5_PDI.shortGoal,
    medium,
    long,
    V5_PDI.updatedAt,
  );
  const insert = db.prepare(
    `INSERT INTO pdi_action (pdi_id, term, title, due_date, status, created_at, updated_at, deleted_at)
     VALUES (1, ?, ?, ?, ?, '2026-10-02T12:00:00.000Z', '2026-10-02T12:00:00.000Z', ?)`,
  );
  for (const row of V5_PDI.actions) insert.run(...row);
}

/** Cria dataDir/portfolio.db na versão pedida (2 a 5) com dados de todos os tipos dessa versão. */
export function createDatabaseAtVersion(
  dataDir: string,
  version: 2 | 3 | 4 | 5,
  options: { pdi?: "plain" | "spaces" } = {},
): string {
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
    if (version >= 5) fillPdiV5(db, options.pdi ?? "plain");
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

/**
 * M7 (701 e 702) e M8 (802): colunas que as migrações 0010, 0011 e 0012 acrescentam e que o servidor preenche ao abrir
 * (feedback.title, delivery.result, delivery.result_metric, outcome.merged_at e pdi_action.done_on). Os testes antigos de migração
 * comparam o banco de antes com o de depois sem essas colunas; o resto da linha tem de ficar igual.
 */
const M7_COLUMNS: Record<string, string[]> = {
  feedback: ["title"],
  delivery: ["result", "result_metric"],
  outcome: ["merged_at"],
  pdi_action: ["done_on"],
};
export function legacyRows(rows: Record<string, unknown[]>): Record<string, unknown[]> {
  return Object.fromEntries(
    Object.entries(rows).map(([table, list]) => [
      table,
      (list as Record<string, unknown>[]).map((row) => {
        const copy = { ...row };
        for (const column of M7_COLUMNS[table] ?? []) delete copy[column];
        return copy;
      }),
    ]),
  );
}
