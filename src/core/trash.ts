import type Database from "better-sqlite3";
import { COMPETENCY_MESSAGES } from "./competency.ts";
import { ConflictError } from "./errors.ts";
import { type MergedOutcome, mergeOutcomes } from "./outcome-merge.ts";
import { PDI_MESSAGES, type PdiTerm } from "./pdi.ts";

/** Dias que um item fica na Lixeira antes de sair de vez (docs/PROJECT.md, ticket 101). */
export const TRASH_RETENTION_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Tipos que podem ir para a Lixeira. Cada tipo novo entra com uma linha.
 * A tabela precisa ter id, updated_at e deleted_at. Os nomes vêm só daqui, nunca de fora.
 * title: coluna que vira o título do item na Lixeira (no Feedback, o que foi dito; ticket 201, R4).
 * term: coluna do prazo do PDI, para o rótulo "Ação do PDI · Curto prazo" (NULL nos tipos sem prazo).
 * A Ação levada junto com o Objetivo (mesmo deleted_at) fica escondida dentro dele (ticket 302, regra 6).
 */
const TRASHABLE = [
  { kind: "delivery", table: "delivery", title: "title", term: "NULL" },
  { kind: "pdi_goal", table: "pdi_goal", title: "text", term: "term" },
  { kind: "pdi_action", table: "pdi_action", title: "title", term: "term" },
  { kind: "feedback", table: "feedback", title: "said", term: "NULL" },
  { kind: "course", table: "course", title: "name", term: "NULL" },
  { kind: "outcome", table: "outcome", title: "description", term: "NULL" },
  { kind: "competency", table: "competency", title: "name", term: "NULL" },
  { kind: "appraisal", table: "appraisal", title: "cycle", term: "NULL" },
] as const;

export type TrashKind = (typeof TRASHABLE)[number]["kind"];

/** term só vem no Objetivo e na Ação do PDI. */
export type TrashItem = { kind: TrashKind; id: number; title: string; deletedAt: string; term?: PdiTerm };

type TrashRow = { kind: TrashKind; id: number; title: string; deleted_at: string; term: PdiTerm | null };

/** A Ação (pdi_action) cujo Objetivo está na Lixeira. */
const GOAL_IN_TRASH = "SELECT 1 FROM pdi_goal g WHERE g.id = pdi_action.goal_id AND g.deleted_at IS NOT NULL";

/** Lixeira genérica (ADR 0002): listar, restaurar e apagar de vez. Só purge usa DELETE. */
export function createTrash(db: Database.Database) {
  const listAll = db.prepare<[], TrashRow>(
    `${TRASHABLE.map(
      ({ kind, table, title, term }) =>
        `SELECT '${kind}' AS kind, id, ${title} AS title, deleted_at, ${term} AS term FROM ${table} WHERE deleted_at IS NOT NULL${
          kind === "pdi_action" ? ` AND NOT EXISTS (${GOAL_IN_TRASH} AND g.deleted_at = pdi_action.deleted_at)` : ""
        }${kind === "outcome" ? " AND merged_at IS NULL" : ""}`,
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

  const actionGoalInTrash = db.prepare<[number], { found: number }>(
    `SELECT 1 AS found FROM pdi_action WHERE id = ? AND deleted_at IS NOT NULL AND EXISTS (${GOAL_IN_TRASH})`,
  );
  const goalDeletedAt = db.prepare<[number], { deleted_at: string }>(
    "SELECT deleted_at FROM pdi_goal WHERE id = ? AND deleted_at IS NOT NULL",
  );
  const restoreGoalActions = db.prepare<[string, number, string]>(
    "UPDATE pdi_action SET deleted_at = NULL, updated_at = ? WHERE goal_id = ? AND deleted_at = ?",
  );
  // Regra 5: o Objetivo volta com as Ações que foram para a Lixeira junto com ele (mesmo deleted_at).
  const restoreGoal = db.transaction((id: number, now: string): boolean => {
    const goal = goalDeletedAt.get(id);
    if (!goal) return false;
    restoreGoalActions.run(now, id, goal.deleted_at);
    return (restoreBy.get("pdi_goal")?.run(now, id).changes ?? 0) > 0;
  });

  // 702 (ADR 0011): o Resultado restaurado volta já fundido na Entrega dele, na mesma transação.
  // Só o que ainda não foi fundido: um Resultado fundido e depois apagado no M5 não está na Lixeira e fica como está.
  const unmergedOutcomeBack = db.prepare<[string, number]>(
    "UPDATE outcome SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL AND merged_at IS NULL",
  );
  const restoreOutcome = db.transaction((id: number, now: Date): MergedOutcome | null => {
    if (unmergedOutcomeBack.run(now.toISOString(), id).changes === 0) return null;
    return mergeOutcomes(db, now, [id])[0] ?? null;
  });

  const purgeAll = TRASHABLE.map(({ table }) =>
    db.prepare<[string]>(`DELETE FROM ${table} WHERE deleted_at IS NOT NULL AND deleted_at <= ?`),
  );
  // 603a: anexo trocado ou removido (não aparece na Lixeira) sai de vez no mesmo prazo. O arquivo sai na limpeza de soltos.
  purgeAll.push(db.prepare<[string]>("DELETE FROM attachment WHERE deleted_at IS NOT NULL AND deleted_at <= ?"));
  const purgeInTransaction = db.transaction((cutoff: string) =>
    purgeAll.reduce((total, statement) => total + statement.run(cutoff).changes, 0),
  );

  // 601a: a Competência não volta se outra ativa já usa o mesmo nome (ADR 0008).
  const competencyNameTaken = db.prepare<[number], { found: number }>(
    `SELECT 1 AS found FROM competency t WHERE t.id = ? AND t.deleted_at IS NOT NULL
     AND EXISTS (SELECT 1 FROM competency a WHERE a.name_key = t.name_key AND a.deleted_at IS NULL)`,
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

    /**
     * Tira o item da Lixeira. Só limpa deleted_at (e updated_at). false se o item não está lá.
     * O Objetivo do PDI volta com as Ações levadas junto; a Ação cujo Objetivo está na Lixeira lança ConflictError.
     */
    restore(kind: string, id: number): boolean {
      const statement = restoreBy.get(kind);
      if (!statement) return false;
      if (kind === "outcome") return restoreOutcome(id, new Date()) !== null;
      const now = new Date().toISOString();
      if (kind === "pdi_goal") return restoreGoal(id, now);
      if (kind === "pdi_action" && actionGoalInTrash.get(id)) throw new ConflictError(PDI_MESSAGES.actionGoalInTrash);
      if (kind === "competency" && competencyNameTaken.get(id))
        throw new ConflictError(COMPETENCY_MESSAGES.restoreClash);
      return statement.run(now, id).changes > 0;
    },

    /** 702: restaura o Resultado e o funde na Entrega; devolve os títulos das Entregas, ou null se ele não estava lá. */
    restoreOutcome(id: number): MergedOutcome | null {
      return restoreOutcome(id, new Date());
    },

    /** Apaga de vez o que está na Lixeira há TRASH_RETENTION_DAYS dias ou mais. Devolve quantos saíram. */
    purge(now: Date): number {
      const cutoff = new Date(now.getTime() - TRASH_RETENTION_DAYS * DAY_MS).toISOString();
      return purgeInTransaction(cutoff);
    },
  };
}

export type Trash = ReturnType<typeof createTrash>;
