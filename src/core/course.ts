// Curso (GLOSSARY), ticket 202: só configura a base de src/core/records.ts.
import type Database from "better-sqlite3";
import { z } from "zod";
import { withCompetencies } from "./competency-links.ts";
import { defineRecordKind, type RecordOf } from "./records.ts";
import { isCalendarDate, parse, visibleLength } from "./schemas.ts";

export const COURSE_STATUSES = ["in_progress", "completed"] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

const NAME_MAX = 300;
const TEXT_MAX = 5000;

export const COURSE_MESSAGES = {
  nameRequired: "Escreva o nome do Curso.",
  nameTooLong: `Use no máximo ${NAME_MAX} caracteres no nome do Curso.`,
  institutionInvalid: "Escreva a instituição só com texto.",
  institutionTooLong: `Use no máximo ${NAME_MAX} caracteres na instituição.`,
  statusInvalid: "Escolha a situação: Em andamento ou Concluído.",
  completedOnInvalid: "Escolha uma data de conclusão que exista.",
  hoursInvalid: "Use só números, ex.: 40.",
  learnedInvalid: "Escreva o que aprendeu só com texto.",
  learnedTooLong: `Use no máximo ${TEXT_MAX} caracteres no que aprendeu.`,
} as const;

const asObject = (input: unknown): object =>
  typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};

/** Texto vazio ou só com espaços vira null. */
const blankToNull = (value: unknown) => (typeof value === "string" && value.trim() === "" ? null : value);

const optionalText = (invalid: string, tooLong: string, max: number) =>
  z.preprocess(
    blankToNull,
    z
      .string({ error: invalid })
      .trim()
      .refine((v) => visibleLength(v) <= max, { error: tooLong })
      .nullish()
      .transform((v) => v ?? null),
  );

/** R3: com Em andamento, a data de conclusão é descartada antes de validar (criar e editar). */
const dropDateWhenInProgress = (value: unknown) =>
  typeof value === "object" && value !== null && (value as { status?: unknown }).status !== "completed"
    ? { ...value, completedOn: null }
    : value;

const CourseInput = z.preprocess(
  dropDateWhenInProgress,
  z.object({
    name: z
      .string({ error: COURSE_MESSAGES.nameRequired })
      .trim()
      .min(1, { error: COURSE_MESSAGES.nameRequired })
      .refine((v) => visibleLength(v) <= NAME_MAX, { error: COURSE_MESSAGES.nameTooLong }),
    institution: optionalText(COURSE_MESSAGES.institutionInvalid, COURSE_MESSAGES.institutionTooLong, NAME_MAX),
    status: z.enum(COURSE_STATUSES, { error: COURSE_MESSAGES.statusInvalid }),
    completedOn: z.preprocess(
      blankToNull,
      z
        .string({ error: COURSE_MESSAGES.completedOnInvalid })
        .refine(isCalendarDate, { error: COURSE_MESSAGES.completedOnInvalid })
        .nullish()
        .transform((v) => v ?? null),
    ),
    hours: z.preprocess(
      blankToNull,
      z
        .number({ error: COURSE_MESSAGES.hoursInvalid })
        .int({ error: COURSE_MESSAGES.hoursInvalid })
        .positive({ error: COURSE_MESSAGES.hoursInvalid })
        .max(100_000, { error: COURSE_MESSAGES.hoursInvalid })
        .nullish()
        .transform((v) => v ?? null),
    ),
    learned: optionalText(COURSE_MESSAGES.learnedInvalid, COURSE_MESSAGES.learnedTooLong, TEXT_MAX),
  }),
);

/** Curso = { id, name, institution, status, completedOn, hours, learned, createdAt, updatedAt } (tests/202.md). */
export type Course = RecordOf<typeof CourseInput> & { competencies: string[] };

export function createCourses(db: Database.Database) {
  const base = defineRecordKind(db, {
    table: "course",
    columns: [
      ["name", "name"],
      ["institution", "institution"],
      ["status", "status"],
      ["completedOn", "completed_on"],
      ["hours", "hours"],
      ["learned", "learned"],
    ],
    schema: CourseInput,
    // R4: Em andamento primeiro ('in_progress' > 'completed'), depois a conclusão mais recente; empate por id.
    orderBy: "status DESC, completed_on DESC, id DESC",
  });
  const countDone = db.prepare<[], { n: number }>(
    "SELECT count(*) AS n FROM course WHERE status = 'completed' AND deleted_at IS NULL",
  );
  const tagged = withCompetencies(db, base, "course_competency", "course_id", (input) =>
    parse(CourseInput, asObject(input)),
  );
  return {
    ...tagged,
    /** R6: Concluídos fora da Lixeira, sem filtro de ano (contador do Painel). */
    countCompleted: (): number => countDone.get()?.n ?? 0,
  };
}
