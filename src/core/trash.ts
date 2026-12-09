import type Database from "better-sqlite3";

/** Dias que um item fica na Lixeira antes de sair de vez (docs/PROJECT.md, ticket 101). */
export const TRASH_RETENTION_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Tipos que podem ir para a Lixeira. Cada tipo novo entra com uma linha.
 * A tabela precisa ter id, title, updated_at e deleted_at. Os nomes vêm só daqui, nunca de fora.
 */
const TRASHABLE = [{ kind: "delivery", table: "delivery" }] as const;

export type TrashKind = (typeof TRASHABLE)[number]["kind"];

export type TrashItem = { kind: TrashKind; id: number; title: string; deletedAt: string };

type TrashRow = { kind: TrashKind; id: number; title: string; deleted_at: string };

/** Lixeira genérica (ADR 0002): listar, restaurar e apagar de vez. Só purge usa DELETE. */
export function createTrash(db: Database.Database) {
  const listAll = db.prepare<[], TrashRow>(
    `${TRASHABLE.map(
      ({ kind, table }) => `SELECT '${kind}' AS kind, id, title, deleted_at FROM ${table} WHERE deleted_at IS NOT NULL`,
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
      return listAll.all().map((row) => ({ kind: row.kind, id: row.id, title: row.title, deletedAt: row.deleted_at }));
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
