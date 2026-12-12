// Competência (GLOSSARY), ticket 601a: nome único entre as ativas (sem diferenciar maiúsculas), tipo e níveis 1..5.
// Evidências vêm das ligações (delivery_competency etc.); só itens fora da Lixeira aparecem. As gavetas ligam no 601b.
import type Database from "better-sqlite3";
import { z } from "zod";
import { ValidationError } from "./errors.ts";
import { parse, visibleLength } from "./schemas.ts";

export const COMPETENCY_TYPES = ["technical", "behavioral"] as const;
export type CompetencyType = (typeof COMPETENCY_TYPES)[number];

const NAME_MAX = 120;

export const COMPETENCY_MESSAGES = {
  nameRequired: "Escreva o nome da Competência.",
  nameTooLong: `Use no máximo ${NAME_MAX} caracteres no nome da Competência.`,
  typeInvalid: "Escolha o tipo: Técnica ou Comportamental.",
  level: "O nível vai de 1 a 5.",
  duplicate: "Já existe uma Competência com esse nome.",
  restoreClash: "Já existe uma Competência com esse nome. Renomeie uma delas antes de restaurar.",
} as const;

const level = z
  .number({ error: COMPETENCY_MESSAGES.level })
  .int({ error: COMPETENCY_MESSAGES.level })
  .min(1, { error: COMPETENCY_MESSAGES.level })
  .max(5, { error: COMPETENCY_MESSAGES.level })
  .nullish()
  .transform((v) => v ?? null);

const CompetencyInput = z.object({
  name: z
    .string({ error: COMPETENCY_MESSAGES.nameRequired })
    .trim()
    .min(1, { error: COMPETENCY_MESSAGES.nameRequired })
    .refine((v) => visibleLength(v) <= NAME_MAX, { error: COMPETENCY_MESSAGES.nameTooLong }),
  type: z.enum(COMPETENCY_TYPES, { error: COMPETENCY_MESSAGES.typeInvalid }),
  currentLevel: level,
  targetLevel: level,
});

/** Chave do nome único (ADR 0008): aparado, NFC e minúsculas pt-BR. Acento conta. */
export const competencyNameKey = (name: string): string => name.trim().normalize("NFC").toLocaleLowerCase("pt-BR");

export type Competency = {
  id: number;
  name: string;
  type: CompetencyType;
  currentLevel: number | null;
  targetLevel: number | null;
  createdAt: string;
  updatedAt: string;
};
export type CompetencyEvidenceKind = "delivery" | "course" | "feedback";
export type CompetencyEvidence = { kind: CompetencyEvidenceKind; id: number; title: string; date: string };
export type CompetencyAction = { id: number; title: string; term: string; status: string; dueDate: string | null };
export type CompetencyDetail = Competency & { evidences: CompetencyEvidence[]; actions: CompetencyAction[] };

type Row = {
  id: number;
  name: string;
  type: CompetencyType;
  current_level: number | null;
  target_level: number | null;
  created_at: string;
  updated_at: string;
};
const COLS = "id, name, type, current_level, target_level, created_at, updated_at";
const toItem = (r: Row): Competency => ({
  id: r.id,
  name: r.name,
  type: r.type,
  currentLevel: r.current_level,
  targetLevel: r.target_level,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
const asObject = (input: unknown): object =>
  typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};
const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });

export function createCompetencies(db: Database.Database) {
  const insert = db.prepare<unknown[], Row>(
    `INSERT INTO competency (name, name_key, type, current_level, target_level, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING ${COLS}`,
  );
  const listActive = db.prepare<[], Row>(`SELECT ${COLS} FROM competency WHERE deleted_at IS NULL`);
  const getActive = db.prepare<[number], Row>(`SELECT ${COLS} FROM competency WHERE id = ? AND deleted_at IS NULL`);
  const updateActive = db.prepare<unknown[], Row>(
    `UPDATE competency SET name = ?, name_key = ?, type = ?, current_level = ?, target_level = ?, updated_at = ?
     WHERE id = ? AND deleted_at IS NULL RETURNING ${COLS}`,
  );
  const markDeleted = db.prepare<[string, string, number]>(
    "UPDATE competency SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
  );
  const sameName = db.prepare<[string, number], { id: number }>(
    "SELECT id FROM competency WHERE name_key = ? AND deleted_at IS NULL AND id <> ?",
  );
  // Evidências: os dois lados fora da Lixeira. Curso em andamento usa o dia em que foi registrado.
  const evidences = db.prepare<[number, number, number], CompetencyEvidence>(
    `SELECT 'delivery' AS kind, d.id, d.title, d.date FROM delivery_competency l
       JOIN delivery d ON d.id = l.delivery_id WHERE l.competency_id = ? AND d.deleted_at IS NULL
     UNION ALL
     SELECT 'course', c.id, c.name, COALESCE(c.completed_on, substr(c.created_at, 1, 10)) FROM course_competency l
       JOIN course c ON c.id = l.course_id WHERE l.competency_id = ? AND c.deleted_at IS NULL
     UNION ALL
     SELECT 'feedback', f.id, f.said, f.date FROM feedback_competency l
       JOIN feedback f ON f.id = l.feedback_id WHERE l.competency_id = ? AND f.deleted_at IS NULL
     ORDER BY date DESC, id DESC`,
  );
  const actions = db.prepare<[number], CompetencyAction>(
    `SELECT a.id, a.title, a.term, a.status, a.due_date AS dueDate FROM pdi_action_competency l
       JOIN pdi_action a ON a.id = l.pdi_action_id
     WHERE l.competency_id = ? AND a.deleted_at IS NULL ORDER BY a.due_date IS NULL, a.due_date, a.id`,
  );

  const valuesOf = (input: unknown, ownId: number) => {
    const data = parse(CompetencyInput, asObject(input));
    const key = competencyNameKey(data.name);
    if (sameName.get(key, ownId)) throw new ValidationError({ name: COMPETENCY_MESSAGES.duplicate });
    return [data.name, key, data.type, data.currentLevel, data.targetLevel] as const;
  };

  return {
    create(input: unknown): Competency {
      const now = new Date().toISOString();
      const row = insert.get(...valuesOf(input, 0), now, now);
      if (!row) throw new Error("A Competência não foi gravada.");
      return toItem(row);
    },

    /** Ordem alfabética sem diferenciar maiúsculas nem acentos (pt-BR). */
    list(): Competency[] {
      return listActive
        .all()
        .map(toItem)
        .sort((a, b) => collator.compare(a.name, b.name) || a.id - b.id);
    },

    /** Detalhe com evidências e Ações ligadas. null se não existe ou está na Lixeira. */
    get(id: number): CompetencyDetail | null {
      const row = getActive.get(id);
      if (!row) return null;
      return { ...toItem(row), evidences: evidences.all(id, id, id), actions: actions.all(id) };
    },

    update(id: number, input: unknown): Competency | null {
      if (!getActive.get(id)) {
        parse(CompetencyInput, asObject(input));
        return null;
      }
      const row = updateActive.get(...valuesOf(input, id), new Date().toISOString(), id);
      return row ? toItem(row) : null;
    },

    remove(id: number): boolean {
      const now = new Date().toISOString();
      return markDeleted.run(now, now, id).changes > 0;
    },
  };
}

export type Competencies = ReturnType<typeof createCompetencies>;
