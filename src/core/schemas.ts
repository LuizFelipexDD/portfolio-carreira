import { z } from "zod";
import { ValidationError } from "./errors.ts";

export const MESSAGES = {
  titleRequired: "Escreva um título para a Entrega.",
  titleTooLong: "Use no máximo 200 caracteres no título.",
  dateRequired: "Escolha a data da Entrega.",
  yearInvalid: "Escolha um ano válido.",
  detailInvalid: "Escreva só texto neste campo.",
  detailTooLong: "Use no máximo 5000 caracteres neste campo.",
  resultTooLong: "Use no máximo 5000 caracteres no resultado.",
  resultMetricTooLong: "Use no máximo 200 caracteres no número ou métrica.",
} as const;

/** AAAA-MM-DD que existe no calendário (2026-02-30 não passa). */
export function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const graphemes = new Intl.Segmenter("pt-BR", { granularity: "grapheme" });

/** Conta caracteres como a pessoa vê: um emoji, mesmo composto, conta 1. */
export function visibleLength(value: string): number {
  let count = 0;
  for (const _ of graphemes.segment(value)) count++;
  return count;
}

const TITLE_MAX = 200;

export const DeliveryInput = z.object({
  date: z.string({ error: MESSAGES.dateRequired }).refine(isCalendarDate, { error: MESSAGES.dateRequired }),
  title: z
    .string({ error: MESSAGES.titleRequired })
    .trim()
    .min(1, { error: MESSAGES.titleRequired })
    .refine((title) => visibleLength(title) <= TITLE_MAX, { error: MESSAGES.titleTooLong }),
});

export type DeliveryInput = z.infer<typeof DeliveryInput>;

const DETAIL_MAX = 5000;
export const RESULT_MAX = 5000;
export const RESULT_METRIC_MAX = 200;
/** Campo opcional da Entrega (ticket 601b): ausente fica undefined (editar mantém); em branco vira null. */
const detailOf = (max: number, tooLong: string) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z
      .string({ error: MESSAGES.detailInvalid })
      .trim()
      .refine((v) => visibleLength(v) <= max, { error: tooLong })
      .nullable()
      .optional(),
  );
const detail = detailOf(DETAIL_MAX, MESSAGES.detailTooLong);

/**
 * Os 4 campos da Entrega do Brief (o que foi feito, valor entregue, desafios e como resolvi) e o Resultado (702).
 * limits: ao editar, o limite do Resultado é o maior entre o normal e o tamanho gravado.
 */
export const deliveryDetails = (limits = { result: RESULT_MAX, resultMetric: RESULT_METRIC_MAX }) =>
  z.object({
    whatWasDone: detail,
    valueDelivered: detail,
    challenges: detail,
    howSolved: detail,
    result: detailOf(limits.result, MESSAGES.resultTooLong),
    resultMetric: detailOf(limits.resultMetric, MESSAGES.resultMetricTooLong),
  });

export const Year = z.coerce
  .number({ error: MESSAGES.yearInvalid })
  .int({ error: MESSAGES.yearInvalid })
  .min(1900, { error: MESSAGES.yearInvalid })
  .max(9999, { error: MESSAGES.yearInvalid });

/** Valida com um esquema do core e lança ValidationError com a primeira mensagem de cada campo. */
export function parse<T extends z.ZodType>(schema: T, input: unknown, field?: string): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? field ?? "input");
    fields[key] ??= issue.message;
  }
  throw new ValidationError(fields);
}
