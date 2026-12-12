// Feedback (GLOSSARY), ticket 201: só configura a base de src/core/records.ts.
import type Database from "better-sqlite3";
import { z } from "zod";
import { withCompetencies } from "./competency-links.ts";
import { defineRecordKind, type RecordOf } from "./records.ts";
import { isCalendarDate, parse, visibleLength } from "./schemas.ts";

export const FEEDBACK_CONTEXTS = ["one_on_one", "appraisal", "informal"] as const;
export const FEEDBACK_TYPES = ["praise", "improvement"] as const;
export type FeedbackContext = (typeof FEEDBACK_CONTEXTS)[number];
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

const SAID_MAX = 5000;
const GIVER_MAX = 200;

export const FEEDBACK_MESSAGES = {
  dateRequired: "Escolha a data do Feedback.",
  saidRequired: "Escreva o que foi dito.",
  saidTooLong: `Use no máximo ${SAID_MAX} caracteres no que foi dito.`,
  giverTooLong: `Use no máximo ${GIVER_MAX} caracteres em "De quem?".`,
  giverInvalid: 'Escreva em "De quem?" só texto.',
  contextInvalid: "Escolha o contexto: 1:1, Avaliação ou Informal.",
  typeInvalid: "Escolha Elogio ou Ponto de melhoria.",
} as const;

/** Texto vazio ou só com espaços vira null. */
const blankToNull = (value: unknown) => (typeof value === "string" && value.trim() === "" ? null : value);

const FeedbackInput = z.object({
  date: z
    .string({ error: FEEDBACK_MESSAGES.dateRequired })
    .refine(isCalendarDate, { error: FEEDBACK_MESSAGES.dateRequired }),
  giver: z.preprocess(
    blankToNull,
    z
      .string({ error: FEEDBACK_MESSAGES.giverInvalid })
      .trim()
      .refine((v) => visibleLength(v) <= GIVER_MAX, { error: FEEDBACK_MESSAGES.giverTooLong })
      .nullish()
      .transform((v) => v ?? null),
  ),
  context: z.preprocess(
    blankToNull,
    z
      .enum(FEEDBACK_CONTEXTS, { error: FEEDBACK_MESSAGES.contextInvalid })
      .nullish()
      .transform((v) => v ?? null),
  ),
  said: z
    .string({ error: FEEDBACK_MESSAGES.saidRequired })
    .trim()
    .min(1, { error: FEEDBACK_MESSAGES.saidRequired })
    .refine((v) => visibleLength(v) <= SAID_MAX, { error: FEEDBACK_MESSAGES.saidTooLong }),
  type: z.enum(FEEDBACK_TYPES, { error: FEEDBACK_MESSAGES.typeInvalid }).default("praise"),
});

/** Feedback = { id, date, giver, context, said, type, createdAt, updatedAt } (docs/specs/tests/201.md). */
export type Feedback = RecordOf<typeof FeedbackInput> & { competencies: string[] };

const asObject = (input: unknown): object =>
  typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};

/** Feedbacks com as etiquetas de Competência (ticket 601b). */
export const createFeedbacks = (db: Database.Database) =>
  withCompetencies(db, createFeedbackRecords(db), "feedback_competency", "feedback_id", (input) =>
    parse(FeedbackInput, asObject(input)),
  );

const createFeedbackRecords = (db: Database.Database) =>
  defineRecordKind(db, {
    table: "feedback",
    columns: [
      ["date", "date"],
      ["giver", "giver"],
      ["context", "context"],
      ["said", "said"],
      ["type", "type"],
    ],
    schema: FeedbackInput,
    orderBy: "date DESC, id DESC",
  });
