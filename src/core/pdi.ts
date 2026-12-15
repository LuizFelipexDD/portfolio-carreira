// PDI (GLOSSARY): um único PDI ativo (linha id 1), com 3 prazos. Cada prazo tem vários Objetivos e cada Ação do PDI
// fica debaixo de 1 Objetivo (ticket 302). As contas (progresso, atrasada, ordem) ficam aqui; a tela e o Painel só
// mostram (spec M1).
import type Database from "better-sqlite3";
import { z } from "zod";
import { TAG_MESSAGES } from "./competency-links.ts";
import { ValidationError } from "./errors.ts";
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
  goalRequired: "Escreva o Objetivo: ele não pode ficar vazio.",
  goalTooLong: "O Objetivo pode ter até 500 caracteres.",
  goalChoose: "Escolha o Objetivo da Ação.",
  goalOtherTerm: "A Ação só pode ir para um Objetivo do mesmo prazo.",
  actionGoalInTrash: "Restaure primeiro o Objetivo desta Ação.",
} as const;

/** Ação do PDI (GLOSSARY). term vem sempre do Objetivo. overdue: prazo antes de hoje e ainda não Feita. */
export type PdiAction = {
  id: number;
  goalId: number;
  term: PdiTerm;
  title: string;
  dueDate: string | null;
  status: PdiStatus;
  overdue: boolean;
  /** Competência ligada (ticket 601b); null sem ligação ou com a Competência na Lixeira. */
  competencyId: number | null;
  competencyName: string | null;
  /** 802: dia (AAAA-MM-DD) em que passou a Feita, gravado só pelo core; null se não está Feita ou foi feita antes da 0012. */
  doneOn: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Objetivo do PDI (GLOSSARY): o prazo nunca muda depois de criado. */
export type PdiGoal = { id: number; term: PdiTerm; text: string; createdAt: string; updatedAt: string };

/** progress: feitas ÷ total, de 0 a 1; null sem Ações. done e total só vêm quando há Ações. */
type Counts = { progress: number | null; done?: number; total?: number };

export type PdiGoalView = PdiGoal & Counts & { actions: PdiAction[] };

/** Prazo do PDI: as contas somam as Ações ativas de todos os Objetivos ativos do prazo. */
export type PdiBlock = { term: PdiTerm } & Counts & { goals: PdiGoalView[] };
export type Pdi = { blocks: PdiBlock[] };

/** Quantas Ações não feitas o checklist "O que fazer" do Painel mostra (SYSTEM.md). */
export const PDI_TODO_LIMIT = 6;

/** Item do checklist do Painel: a Ação com o texto do seu Objetivo (ticket 302, regra 9). */
export type PdiTodo = PdiAction & { goalText: string };

/**
 * PDI no Painel (ticket 103): as contas de cada prazo, sem as Ações, e o checklist "O que fazer".
 * todo: até PDI_TODO_LIMIT Ações não feitas de todos os prazos, do prazo mais próximo ao mais distante.
 * pendingCount: todas as não feitas; actionCount: todas as Ações (0 mostra o convite para abrir o PDI).
 */
export type PdiSummary = {
  blocks: ({ term: PdiTerm } & Counts)[];
  todo: PdiTodo[];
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
const GoalText = z
  .string({ error: PDI_MESSAGES.goalRequired })
  .trim()
  .min(1, { error: PDI_MESSAGES.goalRequired })
  .refine((text) => visibleLength(text) <= 500, { error: PDI_MESSAGES.goalTooLong });
const GoalId = z
  .number({ error: PDI_MESSAGES.goalChoose })
  .int({ error: PDI_MESSAGES.goalChoose })
  .positive({ error: PDI_MESSAGES.goalChoose })
  .max(Number.MAX_SAFE_INTEGER, { error: PDI_MESSAGES.goalChoose });

const CompetencyId = z
  .number({ error: TAG_MESSAGES.competencyChoose })
  .int({ error: TAG_MESSAGES.competencyChoose })
  .positive({ error: TAG_MESSAGES.competencyChoose })
  .max(Number.MAX_SAFE_INTEGER, { error: TAG_MESSAGES.competencyChoose })
  .nullable()
  .optional();

const GoalInput = z.object({ term: Term, text: GoalText });
const GoalPatch = z.object({ text: GoalText });
const ActionInput = z.object({ goalId: GoalId, title: Title, dueDate: DueDate, competencyId: CompetencyId });
const ActionPatch = z.object({
  goalId: GoalId.optional(),
  title: Title.optional(),
  dueDate: DueDate.optional(),
  status: Status.optional(),
  competencyId: CompetencyId,
});

const PDI_ID = 1;

type ActionRow = {
  id: number;
  goal_id: number;
  term: PdiTerm;
  title: string;
  due_date: string | null;
  status: PdiStatus;
  done_on: string | null;
  competency_id?: number | null;
  competency_name?: string | null;
  created_at: string;
  updated_at: string;
};
type GoalRow = { id: number; term: PdiTerm; text: string; created_at: string; updated_at: string };

const ACTION_COLUMNS = "id, goal_id, term, title, due_date, status, done_on, created_at, updated_at";
const GOAL_COLUMNS = "id, term, text, created_at, updated_at";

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
  goalId: row.goal_id,
  term: row.term,
  title: row.title,
  dueDate: row.due_date,
  status: row.status,
  overdue: isOverdue(row, today),
  competencyId: row.competency_id ?? null,
  competencyName: row.competency_name ?? null,
  doneOn: row.done_on ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toGoal = (row: GoalRow): PdiGoal => ({
  id: row.id,
  term: row.term,
  text: row.text,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Contas de um grupo de Ações. Sem Ações: só progress null (não ganha done nem total). */
const countsOf = (actions: PdiAction[]): Counts => {
  if (actions.length === 0) return { progress: null };
  const done = actions.filter((a) => a.status === "done").length;
  return { progress: done / actions.length, done, total: actions.length };
};

const asObject = (input: unknown): object =>
  typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};

const isId = (id: number) => Number.isSafeInteger(id) && id > 0;

export function createPdi(db: Database.Database, options: { today?: () => string } = {}) {
  const today = options.today ?? (() => localToday());

  const listGoals = db.prepare<[number], GoalRow>(
    `SELECT ${GOAL_COLUMNS} FROM pdi_goal WHERE pdi_id = ? AND deleted_at IS NULL ORDER BY id`,
  );
  const readGoal = db.prepare<[number, number], GoalRow>(
    `SELECT ${GOAL_COLUMNS} FROM pdi_goal WHERE id = ? AND pdi_id = ? AND deleted_at IS NULL`,
  );
  const insertGoal = db.prepare<[number, PdiTerm, string, string, string], GoalRow>(
    `INSERT INTO pdi_goal (pdi_id, term, text, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING ${GOAL_COLUMNS}`,
  );
  const updateGoal = db.prepare<[string, string, number, number], GoalRow>(
    `UPDATE pdi_goal SET text = ?, updated_at = ? WHERE id = ? AND pdi_id = ? AND deleted_at IS NULL
     RETURNING ${GOAL_COLUMNS}`,
  );
  const markGoalDeleted = db.prepare<[string, string, number, number]>(
    "UPDATE pdi_goal SET deleted_at = ?, updated_at = ? WHERE id = ? AND pdi_id = ? AND deleted_at IS NULL",
  );
  const markGoalActionsDeleted = db.prepare<[string, string, number]>(
    "UPDATE pdi_action SET deleted_at = ?, updated_at = ? WHERE goal_id = ? AND deleted_at IS NULL",
  );

  // Só as Ações ativas de Objetivos ativos. Ordem: prazo, sem prazo por último, depois id.
  const listActions = db.prepare<[number], ActionRow>(
    `SELECT a.id, a.goal_id, a.term, a.title, a.due_date, a.status, a.done_on, a.created_at, a.updated_at,
       c.id AS competency_id, c.name AS competency_name
     FROM pdi_action a JOIN pdi_goal g ON g.id = a.goal_id
     LEFT JOIN pdi_action_competency l ON l.pdi_action_id = a.id
     LEFT JOIN competency c ON c.id = l.competency_id AND c.deleted_at IS NULL
     WHERE a.pdi_id = ? AND a.deleted_at IS NULL AND g.deleted_at IS NULL
     ORDER BY a.due_date IS NULL, a.due_date, a.id`,
  );
  const readAction = db.prepare<[number, number], ActionRow>(
    `SELECT ${ACTION_COLUMNS} FROM pdi_action WHERE id = ? AND pdi_id = ? AND deleted_at IS NULL`,
  );
  const insertAction = db.prepare<[number, number, PdiTerm, string, string, string, string], ActionRow>(
    `INSERT INTO pdi_action (pdi_id, goal_id, term, title, due_date, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'todo', ?, ?) RETURNING ${ACTION_COLUMNS}`,
  );
  const updateAction = db.prepare<[number, string, string | null, PdiStatus, string | null, string, number], ActionRow>(
    `UPDATE pdi_action SET goal_id = ?, title = ?, due_date = ?, status = ?, done_on = ?, updated_at = ?
     WHERE id = ? AND deleted_at IS NULL RETURNING ${ACTION_COLUMNS}`,
  );
  const markActionDeleted = db.prepare<[string, string, number, number]>(
    "UPDATE pdi_action SET deleted_at = ?, updated_at = ? WHERE id = ? AND pdi_id = ? AND deleted_at IS NULL",
  );

  const activeCompetency = db.prepare<[number], { id: number; name: string }>(
    "SELECT id, name FROM competency WHERE id = ? AND deleted_at IS NULL",
  );
  const linkedCompetency = db.prepare<[number], { id: number; name: string }>(
    `SELECT c.id, c.name FROM pdi_action_competency l JOIN competency c ON c.id = l.competency_id
     WHERE l.pdi_action_id = ? AND c.deleted_at IS NULL`,
  );
  // "Nenhuma" só tira a ligação com Competência ativa; a da Lixeira fica para o restaurar (ADR 0008).
  const clearCompetency = db.prepare<[number]>(
    `DELETE FROM pdi_action_competency WHERE pdi_action_id = ?
     AND competency_id IN (SELECT id FROM competency WHERE deleted_at IS NULL)`,
  );
  // Uma Competência por Ação: escolher outra substitui também a ligação guardada da Lixeira.
  const linkCompetency = db.prepare<[number, number]>(
    "INSERT OR REPLACE INTO pdi_action_competency (pdi_action_id, competency_id) VALUES (?, ?)",
  );

  /** Liga (ou tira, com null) a Competência da Ação. Só Competência ativa; senão, erro em competencyId. */
  const setCompetency = (actionId: number, competencyId: number | null) => {
    if (competencyId !== null && !activeCompetency.get(competencyId)) {
      throw new ValidationError({ competencyId: TAG_MESSAGES.competencyChoose });
    }
    clearCompetency.run(actionId);
    if (competencyId !== null) linkCompetency.run(actionId, competencyId);
  };

  /** Linha da Ação com a Competência ligada, para devolver depois de gravar. */
  const withCompetency = (row: ActionRow): ActionRow => {
    const c = linkedCompetency.get(row.id);
    return { ...row, competency_id: c?.id ?? null, competency_name: c?.name ?? null };
  };

  /** Objetivo ativo para receber a Ação; senão, erro em goalId. */
  const activeGoal = (goalId: number): GoalRow => {
    const goal = readGoal.get(goalId, PDI_ID);
    if (!goal) throw new ValidationError({ goalId: PDI_MESSAGES.goalChoose });
    return goal;
  };

  const createAction = db.transaction((input: z.infer<typeof ActionInput>): ActionRow => {
    const goal = activeGoal(input.goalId);
    const now = new Date().toISOString();
    const row = insertAction.get(PDI_ID, goal.id, goal.term, input.title, input.dueDate, now, now);
    if (!row) throw new Error("A Ação não foi gravada.");
    if (input.competencyId != null) setCompetency(row.id, input.competencyId);
    return withCompetency(row);
  });

  const patchAction = db.transaction((id: number, patch: z.infer<typeof ActionPatch>): ActionRow | null => {
    const row = readAction.get(id, PDI_ID);
    if (!row) return null;
    let goalId = row.goal_id;
    if (patch.goalId !== undefined && patch.goalId !== row.goal_id) {
      const goal = activeGoal(patch.goalId);
      // Regra 3: mover só entre Objetivos do mesmo prazo; o term da Ação nunca muda.
      if (goal.term !== row.term) throw new ValidationError({ goalId: PDI_MESSAGES.goalOtherTerm });
      goalId = goal.id;
    }
    if (patch.competencyId !== undefined) setCompetency(id, patch.competencyId);
    // 802, regra 3: passou a Feita → hoje do core; saiu de Feita → NULL; continuou Feita → a data fica (mesmo NULL).
    // Ninguém manda a data: doneOn não está no ActionPatch (o zod descarta campos a mais).
    const status = patch.status ?? row.status;
    const doneOn = status !== "done" ? null : row.status === "done" ? row.done_on : today();
    const updated = updateAction.get(
      goalId,
      patch.title ?? row.title,
      patch.dueDate ?? row.due_date,
      status,
      doneOn,
      new Date().toISOString(),
      id,
    );
    return updated ? withCompetency(updated) : null;
  });

  const lastActionDeleted = db.prepare<[number], { at: string | null }>(
    "SELECT max(deleted_at) AS at FROM pdi_action WHERE goal_id = ?",
  );

  /** Regra 5: o Objetivo e as suas Ações ativas ganham o mesmo deleted_at, numa transação só. O carimbo fica
   * depois do de qualquer Ação já apagada (mesmo milissegundo), para restaurar não trazer a Ação de volta. */
  const removeGoal = db.transaction((id: number): boolean => {
    const last = lastActionDeleted.get(id)?.at;
    let at = Date.now();
    if (last && Date.parse(last) >= at) at = Date.parse(last) + 1;
    const now = new Date(at).toISOString();
    if (markGoalDeleted.run(now, now, id, PDI_ID).changes === 0) return false;
    markGoalActionsDeleted.run(now, now, id);
    return true;
  });

  const activeActions = (day: string) => listActions.all(PDI_ID).map((row) => toAction(row, day));

  return {
    /** Os 3 prazos, sempre na ordem curto, médio, longo. today (AAAA-MM-DD) decide o que está atrasado. */
    get(options: { today?: string } = {}): Pdi {
      const day = options.today ?? today();
      const goals = listGoals.all(PDI_ID).map(toGoal);
      const actions = activeActions(day);
      return {
        blocks: PDI_TERMS.map((term) => {
          const views = goals
            .filter((g) => g.term === term)
            .map((g): PdiGoalView => {
              const mine = actions.filter((a) => a.goalId === g.id);
              return { ...g, ...countsOf(mine), actions: mine };
            });
          return { term, ...countsOf(views.flatMap((g) => g.actions)), goals: views };
        }),
      };
    },

    /** Resumo para o Painel. A ordem do checklist é a mesma das Ações: prazo, sem prazo por último, depois id. */
    summary(options: { today?: string } = {}): PdiSummary {
      const day = options.today ?? today();
      const goalText = new Map(listGoals.all(PDI_ID).map((g) => [g.id, g.text]));
      const actions = activeActions(day);
      const pending = actions.filter((a) => a.status !== "done");
      return {
        blocks: PDI_TERMS.map((term) => ({ term, ...countsOf(actions.filter((a) => a.term === term)) })),
        todo: pending.slice(0, PDI_TODO_LIMIT).map((a) => ({ ...a, goalText: goalText.get(a.goalId) ?? "" })),
        pendingCount: pending.length,
        actionCount: actions.length,
      };
    },

    goals: {
      /** Texto aparado, de 1 a 500 caracteres. */
      create(input: unknown): PdiGoal {
        const { term, text } = parse(GoalInput, asObject(input));
        const now = new Date().toISOString();
        const row = insertGoal.get(PDI_ID, term, text, now, now);
        if (!row) throw new Error("O Objetivo não foi gravado.");
        return toGoal(row);
      },

      /** 604b: um Objetivo fora da Lixeira, ou null. */
      get(id: number): PdiGoal | null {
        if (!isId(id)) return null;
        const row = readGoal.get(id, PDI_ID);
        return row ? toGoal(row) : null;
      },

      /** Troca só o texto; term que vier é ignorado. null: o Objetivo não existe ou está na Lixeira. */
      update(id: number, input: unknown): PdiGoal | null {
        const { text } = parse(GoalPatch, asObject(input));
        if (!isId(id)) return null;
        const row = updateGoal.get(text, new Date().toISOString(), id, PDI_ID);
        return row ? toGoal(row) : null;
      },

      /** Vai para a Lixeira levando as suas Ações ativas (regra 5). */
      remove(id: number): boolean {
        if (!isId(id)) return false;
        return removeGoal(id);
      },
    },

    actions: {
      /** Nova Ação nasce A fazer, no prazo do seu Objetivo. Objetivo, título e prazo são obrigatórios. */
      create(input: unknown): PdiAction {
        return toAction(createAction(parse(ActionInput, asObject(input))), today());
      },

      /** 604b: uma Ação fora da Lixeira, ou null. */
      get(id: number): PdiAction | null {
        if (!isId(id)) return null;
        const row = readAction.get(id, PDI_ID);
        return row ? toAction(withCompetency(row), today()) : null;
      },

      /** Muda só o que veio; goalId move entre Objetivos do mesmo prazo. null: a Ação não existe ou está apagada. */
      update(id: number, input: unknown): PdiAction | null {
        const patch = parse(ActionPatch, asObject(input));
        if (!isId(id)) return null;
        const row = patchAction(id, patch);
        return row ? toAction(row, today()) : null;
      },

      /** Apagar só preenche deleted_at (ARCHITECTURE regra 4); a Ação sai do Objetivo e da conta das barras. */
      remove(id: number): boolean {
        if (!isId(id)) return false;
        const now = new Date().toISOString();
        return markActionDeleted.run(now, now, id, PDI_ID).changes > 0;
      },
    },
  };
}

export type PdiApi = ReturnType<typeof createPdi>;
