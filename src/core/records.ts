// Base dos tipos simples de registro (ticket 201, R3): Feedback agora, Curso e Resultado depois só configuram.
// Mesmas regras da Entrega: apagar só marca deleted_at, item na Lixeira não se edita nem se apaga de novo,
// erros do zod em português por campo. Tabela, colunas e ordem vêm só de constantes do código, nunca de fora.
import type Database from "better-sqlite3";
import type { z } from "zod";
import { parse } from "./schemas.ts";

/** [campo do objeto, coluna do banco], na ordem da tabela. id, created_at, updated_at e deleted_at vêm sozinhos. */
export type ColumnSpec = readonly (readonly [field: string, column: string])[];

export type RecordKindConfig<S extends z.ZodType> = {
  table: string;
  columns: ColumnSpec;
  /** Esquema da entrada: devolve um objeto com exatamente os campos de columns. */
  schema: S;
  /** Ex.: "date DESC, id DESC" ou "COALESCE(period_end, period_start) DESC, id DESC". */
  orderBy: string;
};

export type RecordOf<S extends z.ZodType> = { id: number } & z.infer<S> & { createdAt: string; updatedAt: string };

const IDENTIFIER = /^[a-z][a-z0-9_]*$/;
/** Termo da ordem: coluna, substr(coluna, n, n) ou COALESCE de colunas e substr (ADR 0008, Avaliação). */
const ORDER_TERM = String.raw`(?:[a-z][a-z0-9_]*|COALESCE\((?:[a-z][a-z0-9_]*|substr\([a-z][a-z0-9_]*, \d+, \d+\))(?:, (?:[a-z][a-z0-9_]*|substr\([a-z][a-z0-9_]*, \d+, \d+\)))*\))(?: (?:ASC|DESC))?`;
const ORDER_BY = new RegExp(`^${ORDER_TERM}(?:, ${ORDER_TERM})*$`);

/** Qualquer coisa que não seja um objeto simples vira {}, e cai nas mensagens em português dos campos. */
const asObject = (input: unknown): object =>
  typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};

/** Confere os nomes ao montar: um erro de configuração aparece na partida, não numa consulta. */
function checkConfig({ table, columns, orderBy }: RecordKindConfig<z.ZodType>) {
  for (const name of [table, ...columns.map(([, column]) => column)]) {
    if (!IDENTIFIER.test(name)) throw new Error(`Nome inválido na configuração do registro: ${name}`);
  }
  if (!ORDER_BY.test(orderBy)) throw new Error(`Ordem inválida na configuração do registro: ${orderBy}`);
}

/** Monta create, list, update, remove e count de um tipo simples sobre o banco aberto. */
export function defineRecordKind<S extends z.ZodType>(db: Database.Database, config: RecordKindConfig<S>) {
  checkConfig(config);
  const { table, columns, schema, orderBy } = config;
  type Row = Record<string, unknown> & { id: number; created_at: string; updated_at: string };
  type Item = RecordOf<S>;

  const cols = columns.map(([, column]) => column);
  const selected = ["id", ...cols, "created_at", "updated_at"].join(", ");
  const insert = db.prepare<unknown[], Row>(
    `INSERT INTO ${table} (${[...cols, "created_at", "updated_at"].join(", ")})
     VALUES (${[...cols, "created_at", "updated_at"].map(() => "?").join(", ")}) RETURNING ${selected}`,
  );
  const listActive = db.prepare<[], Row>(
    `SELECT ${selected} FROM ${table} WHERE deleted_at IS NULL ORDER BY ${orderBy}`,
  );
  const getActive = db.prepare<[number], Row>(`SELECT ${selected} FROM ${table} WHERE id = ? AND deleted_at IS NULL`);
  const countActive = db.prepare<[], { n: number }>(`SELECT count(*) AS n FROM ${table} WHERE deleted_at IS NULL`);
  const updateActive = db.prepare<unknown[], Row>(
    `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(", ")}, updated_at = ?
     WHERE id = ? AND deleted_at IS NULL RETURNING ${selected}`,
  );
  const markDeleted = db.prepare<[string, string, number]>(
    `UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`,
  );

  const toItem = (row: Row): Item => {
    const item: Record<string, unknown> = { id: row.id };
    for (const [field, column] of columns) item[field] = row[column] ?? null;
    item.createdAt = row.created_at;
    item.updatedAt = row.updated_at;
    return item as Item;
  };
  const valuesOf = (input: unknown): unknown[] => {
    const data = parse(schema, asObject(input)) as Record<string, unknown>;
    return columns.map(([field]) => data[field] ?? null);
  };

  return {
    create(input: unknown): Item {
      const values = valuesOf(input);
      const now = new Date().toISOString();
      const row = insert.get(...values, now, now);
      if (!row) throw new Error("O registro não foi gravado.");
      return toItem(row);
    },

    list(): Item[] {
      return listActive.all().map(toItem);
    },

    /** Um item fora da Lixeira, ou null (604: a IA lê antes de editar só o que mandou). */
    get(id: number): Item | null {
      const row = getActive.get(id);
      return row ? toItem(row) : null;
    },

    /** Troca todos os campos. null se o item não existe ou está na Lixeira (só leitura). */
    update(id: number, input: unknown): Item | null {
      const values = valuesOf(input);
      const row = updateActive.get(...values, new Date().toISOString(), id);
      return row ? toItem(row) : null;
    },

    /** Apagar nunca apaga: só preenche deleted_at (Lixeira). false se não existe ou já está lá. */
    remove(id: number): boolean {
      const now = new Date().toISOString();
      return markDeleted.run(now, now, id).changes > 0;
    },

    /** Itens fora da Lixeira, sem filtro de ano. */
    count(): number {
      return countActive.get()?.n ?? 0;
    },
  };
}

export type RecordKind<S extends z.ZodType> = ReturnType<typeof defineRecordKind<S>>;
