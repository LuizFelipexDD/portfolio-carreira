// PDI (GLOSSARY): um único PDI ativo (linha id 1), com 3 blocos e as Ações do PDI.
// As contas (progresso, atrasada, ordem) ficam aqui; a tela e o Painel só mostram (spec M1).
import type Database from "better-sqlite3";
import { z } from "zod";
import { isCalendarDate, parse, visibleLength } from "./schemas.ts";

export const PDI_TERMS = ["short", "medium", "long"] as const;
export type PdiTerm = (typeof PDI_TERMS)[number];
export const PDI_STATUSES = ["todo", "doing", "done"] as const;
export type PdiStatus = (typeof PDI_STATUSES)[number];

export const PDI_MESSAGES = {
  termInvalid: "Escolha um dos 3 blocos do PDI.",
  titleRequired: "Escreva um título para a Ação.",
  titleTooLong: "Use no máximo 200 caracteres no título.",
  dueDateRequired: "Escolha o prazo.",
  statusInvalid: "Escolha a situação: A fazer, Em andamento ou Feita.",
  goalTooLong: "Use no máximo 500 caracteres no objetivo.",
  goalNotText: "Escreva o objetivo como texto.",
} as const;

/** Ação do PDI (GLOSSARY). overdue: prazo antes de hoje e ainda não Feita. */
export type PdiAction = {
  id: number;
  term: PdiTerm;
  title: string;
  dueDate: string | null;
  status: PdiStatus;
  overdue: boolean;
  createdAt: string;
  updatedAt: string;
};

/** progress: feitas ÷ total do bloco, de 0 a 1; null sem Ações. done e total só vêm quando o bloco tem Ações. */
export type PdiBlock = {
  term: PdiTerm;
  goal: string | null;
  progress: number | null;
  done?: number;
  total?: number;
  actions: PdiAction[];
};
export type Pdi = { blocks: PdiBlock[] };

/** Quantas Ações não feitas o checklist "O que fazer" do Painel mostra (SYSTEM.md). */
export const PDI_TODO_LIMIT = 6;

/**
 * PDI no Painel (ticket 103): as contas de cada bloco, sem as Ações, e o checklist "O que fazer".
 * todo: até PDI_TODO_LIMIT Ações não feitas de todos os blocos, do prazo mais próximo ao mais distante.
 * pendingCount: todas as não feitas; actionCount: todas as Ações (0 mostra o convite para abrir o PDI).
 */
export type PdiSummary = {
  blocks: Pick<PdiBlock, "term" | "progress" | "done" | "total">[];
  todo: PdiAction[];
  pendingCount: number;
  actionCount: number;
};

const Term = z.enum(PDI_TERMS, { error: PDI_MESSAGES.termInvalid });
const Title = z
  .string({ error: PDI_MESSAGES.titleRequired })
  .trim()
  .min(1, { error: PDI_MESSAGES.titleRequired })
  .refine((title) => visibleLength(title) <= 200, { error: PDI_MESSAGES.titleTooLong });
const DueDate = z
  .string({ error: PDI_MESSAGES.dueDateRequired })
  .refine(isCalendarDate, { error: PDI_MESSAGES.dueDateRequired });
const Status = z.enum(PDI_STATUSES, { error: PDI_MESSAGES.statusInvalid });

const ActionInput = z.object({ term: Term, title: Title, dueDate: DueDate });
const ActionPatch = z.object({ title: Title.optional(), dueDate: DueDate.optional(), status: Status.optional() });
const Goal = z
  .string({ error: PDI_MESSAGES.goalNotText })
  .nullish()
  .transform((goal) => goal?.trim() || null)
  .refine((goal) => goal === null || visibleLength(goal) <= 500, { error: PDI_MESSAGES.goalTooLong });

/** Coluna do objetivo de cada bloco. Lista fixa: o nome da coluna nunca vem de fora. */
const GOAL_COLUMN = { short: "short_goal", medium: "medium_goal", long: "long_goal" } as const;

const PDI_ID = 1;

type ActionRow = {
  id: number;
  term: PdiTerm;
  title: string;
  due_date: string | null;
  status: PdiStatus;
  created_at: string;
  updated_at: string;
};
type GoalsRow = { short_goal: string | null; medium_goal: string | null; long_goal: string | null };

const ACTION_COLUMNS = "id, term, title, due_date, status, created_at, updated_at";

/** Hoje em AAAA-MM-DD no fuso do processo (TZ). */
export const localToday = (timeZone?: string): string => {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA").format(new Date());
  }
};

/** Vence hoje não é atrasada; Feita nunca é. */
const isOverdue = (row: ActionRow, today: string) =>
  row.status !== "done" && row.due_date !== null && row.due_date < today;

const toAction = (row: ActionRow, today: string): PdiAction => ({
  id: row.id,
  term: row.term,
  title: row.title,
  dueDate: row.due_date,
  status: row.status,
  overdue: isOverdue(row, today),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Contas do bloco. Sem Ações: só progress null (o bloco vazio não ganha done nem total). */
const countsOf = (actions: PdiAction[]): Pick<PdiBlock, "progress" | "done" | "total"> => {
  if (actions.length === 0) return { progress: null };
  const done = actions.filter((a) => a.status === "done").length;
  return { progress: done / actions.length, done, total: actions.length };
};

const asObject = (input: unknown): object =>
  typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};

const isId = (id: number) => Number.isSafeInteger(id) && id > 0;

export function createPdi(db: Database.Database, options: { today?: () => string } = {}) {
  const today = options.today ?? (() => localToday());

  const readGoals = db.prepare<[number], GoalsRow>("SELECT short_goal, medium_goal, long_goal FROM pdi WHERE id = ?");
  // Ordem do bloco: prazo, sem prazo por último, depois id.
  const listActions = db.prepare<[number], ActionRow>(
    `SELECT ${ACTION_COLUMNS} FROM pdi_action
     WHERE pdi_id = ? AND deleted_at IS NULL ORDER BY due_date IS NULL, due_date, id`,
  );
  const readAction = db.prepare<[number, number], ActionRow>(
    `SELECT ${ACTION_COLUMNS} FROM pdi_action WHERE id = ? AND pdi_id = ? AND deleted_at IS NULL`,
  );
  const insertAction = db.prepare<[number, PdiTerm, string, string, string, string], ActionRow>(
    `INSERT INTO pdi_action (pdi_id, term, title, due_date, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'todo', ?, ?) RETURNING ${ACTION_COLUMNS}`,
  );
  const updateAction = db.prepare<[string, string | null, PdiStatus, string, number], ActionRow>(
    `UPDATE pdi_action SET title = ?, due_date = ?, status = ?, updated_at = ?
     WHERE id = ? AND deleted_at IS NULL RETURNING ${ACTION_COLUMNS}`,
  );
  const markDeleted = db.prepare<[string, string, number, number]>(
    "UPDATE pdi_action SET deleted_at = ?, updated_at = ? WHERE id = ? AND pdi_id = ? AND deleted_at IS NULL",
  );
  const writeGoal = Object.fromEntries(
    PDI_TERMS.map((term) => [
      term,
      db.prepare<[string | null, string, number]>(
        `UPDATE pdi SET ${GOAL_COLUMN[term]} = ?, updated_at = ? WHERE id = ?`,
      ),
    ]),
  ) as Record<PdiTerm, Database.Statement<[string | null, string, number]>>;

  const patchAction = db.transaction((id: number, patch: z.infer<typeof ActionPatch>): ActionRow | null => {
    const row = readAction.get(id, PDI_ID);
    if (!row) return null;
    return (
      updateAction.get(
        patch.title ?? row.title,
        patch.dueDate ?? row.due_date,
        patch.status ?? row.status,
        new Date().toISOString(),
        id,
      ) ?? null
    );
  });

  return {
    /** Os 3 blocos, sempre na ordem curto, médio, longo. today (AAAA-MM-DD) decide o que está atrasado. */
    get(options: { today?: string } = {}): Pdi {
      const day = options.today ?? today();
      const goals = readGoals.get(PDI_ID);
      const actions = listActions.all(PDI_ID).map((row) => toAction(row, day));
      return {
        blocks: PDI_TERMS.map((term) => {
          const mine = actions.filter((a) => a.term === term);
          return { term, goal: goals?.[GOAL_COLUMN[term]] ?? null, ...countsOf(mine), actions: mine };
        }),
      };
    },

    /** Resumo para o Painel. A ordem do checklist é a mesma dos blocos: prazo, sem prazo por último, depois id. */
    summary(options: { today?: string } = {}): PdiSummary {
      const day = options.today ?? today();
      const actions = listActions.all(PDI_ID).map((row) => toAction(row, day));
      const pending = actions.filter((a) => a.status !== "done");
      return {
        blocks: PDI_TERMS.map((term) => ({ term, ...countsOf(actions.filter((a) => a.term === term)) })),
        todo: pending.slice(0, PDI_TODO_LIMIT),
        pendingCount: pending.length,
        actionCount: actions.length,
      };
    },

    /** Apara espaços; vazio vira null (o bloco volta a mostrar o convite). */
    setGoal(term: unknown, goal: unknown): { term: PdiTerm; goal: string | null } {
      const { term: t, goal: g } = parse(z.object({ term: Term, goal: Goal }), { term, goal });
      writeGoal[t].run(g, new Date().toISOString(), PDI_ID);
      return { term: t, goal: g };
    },

    actions: {
      /** Nova Ação nasce A fazer. Título e prazo são obrigatórios (decisão do PM). */
      create(input: unknown): PdiAction {
        const { term, title, dueDate } = parse(ActionInput, asObject(input));
        const now = new Date().toISOString();
        const row = insertAction.get(PDI_ID, term, title, dueDate, now, now);
        if (!row) throw new Error("A Ação não foi gravada.");
        return toAction(row, today());
      },

      /** Muda só o que veio. null: a Ação não existe ou está apagada. */
      update(id: number, input: unknown): PdiAction | null {
        const patch = parse(ActionPatch, asObject(input));
        if (!isId(id)) return null;
        const row = patchAction(id, patch);
        return row ? toAction(row, today()) : null;
      },

      /** Apagar só preenche deleted_at (ARCHITECTURE regra 4); a Ação sai do bloco e da conta da barra. */
      remove(id: number): boolean {
        if (!isId(id)) return false;
        const now = new Date().toISOString();
        return markDeleted.run(now, now, id, PDI_ID).changes > 0;
      },
    },
  };
}

export type PdiApi = ReturnType<typeof createPdi>;
