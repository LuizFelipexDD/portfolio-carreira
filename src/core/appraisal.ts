// Avaliação (GLOSSARY), ticket 602: só configura a base de src/core/records.ts (ADR 0008).
import type Database from "better-sqlite3";
import { z } from "zod";
import { defineRecordKind, type RecordOf } from "./records.ts";
import { isCalendarDate, visibleLength } from "./schemas.ts";

const CYCLE_MAX = 200;
const TEXT_MAX = 5000;

export const APPRAISAL_MESSAGES = {
  cycleRequired: "Escreva o ciclo da Avaliação.",
  cycleTooLong: `Use no máximo ${CYCLE_MAX} caracteres no ciclo.`,
  dateInvalid: "Escolha uma data que exista.",
  rangeInverted: "A data “Até” vem antes da data “De”.",
  textInvalid: "Escreva só com texto.",
  textTooLong: `Use no máximo ${TEXT_MAX.toLocaleString("pt-BR")} caracteres.`,
} as const;

/** Texto vazio ou só com espaços vira null. */
const blankToNull = (value: unknown) => (typeof value === "string" && value.trim() === "" ? null : value);

const optionalText = z.preprocess(
  blankToNull,
  z
    .string({ error: APPRAISAL_MESSAGES.textInvalid })
    .trim()
    .refine((v) => visibleLength(v) <= TEXT_MAX, { error: APPRAISAL_MESSAGES.textTooLong })
    .nullish()
    .transform((v) => v ?? null),
);

const optionalDate = z.preprocess(
  blankToNull,
  z
    .string({ error: APPRAISAL_MESSAGES.dateInvalid })
    .refine(isCalendarDate, { error: APPRAISAL_MESSAGES.dateInvalid })
    .nullish()
    .transform((v) => v ?? null),
);

const AppraisalInput = z
  .object({
    cycle: z
      .string({ error: APPRAISAL_MESSAGES.cycleRequired })
      .trim()
      .min(1, { error: APPRAISAL_MESSAGES.cycleRequired })
      .refine((v) => visibleLength(v) <= CYCLE_MAX, { error: APPRAISAL_MESSAGES.cycleTooLong }),
    periodStart: optionalDate,
    periodEnd: optionalDate,
    grade: optionalText,
    strengths: optionalText,
    improvements: optionalText,
    summary: optionalText,
  })
  .refine((a) => !a.periodStart || !a.periodEnd || a.periodEnd >= a.periodStart, {
    error: APPRAISAL_MESSAGES.rangeInverted,
    path: ["periodEnd"],
  });

/** Avaliação = { id, cycle, periodStart, periodEnd, grade, strengths, improvements, summary, createdAt, updatedAt }. */
export type Appraisal = RecordOf<typeof AppraisalInput>;

/** O que o Painel mostra no cartão "Última Avaliação". */
export type LastAppraisal = { cycle: string; grade: string | null };

export function createAppraisals(db: Database.Database) {
  const base = defineRecordKind(db, {
    table: "appraisal",
    columns: [
      ["cycle", "cycle"],
      ["periodStart", "period_start"],
      ["periodEnd", "period_end"],
      ["grade", "grade"],
      ["strengths", "strengths"],
      ["improvements", "improvements"],
      ["summary", "summary"],
    ],
    schema: AppraisalInput,
    // ADR 0008: "Até", senão "De", senão o dia do registro; empate pelo id maior.
    orderBy: "COALESCE(period_end, period_start, substr(created_at, 1, 10)) DESC, id DESC",
  });
  const first = db.prepare<[], LastAppraisal>(
    `SELECT cycle, grade FROM appraisal WHERE deleted_at IS NULL
     ORDER BY COALESCE(period_end, period_start, substr(created_at, 1, 10)) DESC, id DESC LIMIT 1`,
  );
  return {
    ...base,
    /** A 1ª da lista (ciclo e conceito), sem filtro de ano; null sem Avaliação fora da Lixeira. */
    last: (): LastAppraisal | null => first.get() ?? null,
  };
}
