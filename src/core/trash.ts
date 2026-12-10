import type Database from "better-sqlite3";
import type { PdiTerm } from "./pdi.ts";

/** Dias que um item fica na Lixeira antes de sair de vez (docs/PROJECT.md, ticket 101). */
export const TRASH_RETENTION_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Tipos que podem ir para a Lixeira. Cada tipo novo entra com uma linha.
 * A tabela precisa ter id, updated_at e deleted_at. Os nomes vêm só daqui, nunca de fora.
 * title: coluna que vira o título do item na Lixeira (no Feedback, o que foi dito; ticket 201, R4).
 * term: coluna do bloco do PDI, para o rótulo "Ação do PDI · Curto prazo" (NULL nos tipos sem bloco).
 */
const TRASHABLE = [
  { kind: "delivery", table: "delivery", title: "title", term: "NULL" },
  { kind: "pdi_action", table: "pdi_action", title: "title", term: "term" },
  { kind: "feedback", table: "feedback", title: "said", term: "NULL" },
  { kind: "course", table: "course", title: "name", term: "NULL" },
  { kind: "outcome", table: "outcome", title: "description", term: "NULL" },
] as const;

export type TrashKind = (typeof TRASHABLE)[number]["kind"];

/** term só vem na Ação do PDI. */
export type TrashItem = { kind: TrashKind; id: number; title: string; deletedAt: string; term?: PdiTerm };

type TrashRow = { kind: TrashKind; id: number; title: string; deleted_at: string; term: PdiTerm | null };

/** Lixeira genérica (ADR 0002): listar, restaurar e apagar de vez. Só purge usa DELETE. */
export function createTrash(db: Database.Database) {
  const listAll = db.prepare<[], TrashRow>(
    `${TRASHABLE.map(
      ({ kind, table, title, term }) =>
        `SELECT '${kind}' AS kind, id, ${title} AS title, deleted_at, ${term} AS term FROM ${table} WHERE deleted_at IS NOT NULL`,
    ).join(" UNION ALL ")} ORDER BY deleted_at DESC, id DESC`,
  );

  const restoreBy = new Map(
    TRASHABLE.map(({ kind, table }) => [
      kind as string,
      db.prepare<[string, number]>(
        `UPDATE ${table} SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL`,
      ),
    ]),
  );

  const purgeAll = TRASHABLE.map(({ table }) =>
    db.prepare<[string]>(`DELETE FROM ${table} WHERE deleted_at IS NOT NULL AND deleted_at <= ?`),
  );
  const purgeInTransaction = db.transaction((cutoff: string) =>
    purgeAll.reduce((total, statement) => total + statement.run(cutoff).changes, 0),
  );

  return {
    /** Itens apagados, do mais novo para o mais antigo. */
    list(): TrashItem[] {
      return listAll.all().map((row) => ({
        kind: row.kind,
        id: row.id,
        title: row.title,
        deletedAt: row.deleted_at,
        ...(row.term === null ? {} : { term: row.term }),
      }));
    },

    /** Tira o item da Lixeira. Só limpa deleted_at (e updated_at). false se o item não está lá. */
    restore(kind: string, id: number): boolean {
      const statement = restoreBy.get(kind);
      if (!statement) return false;
      return statement.run(new Date().toISOString(), id).changes > 0;
    },

    /** Apaga de vez o que está na Lixeira há TRASH_RETENTION_DAYS dias ou mais. Devolve quantos saíram. */
    purge(now: Date): number {
      const cutoff = new Date(now.getTime() - TRASH_RETENTION_DAYS * DAY_MS).toISOString();
      return purgeInTransaction(cutoff);
    },
  };
}

export type Trash = ReturnType<typeof createTrash>;
