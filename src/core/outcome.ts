// Resultado (GLOSSARY), ticket 203: a base de src/core/records.ts mais a ligação com Entregas (outcome_delivery).
// R2: apagar ou restaurar nunca mexe na ligação; a leitura só esconde a Entrega que está na Lixeira.
// R3: editar só troca as ligações com Entregas ativas; as com Entrega na Lixeira ficam e voltam ao restaurar.
import type Database from "better-sqlite3";
import { z } from "zod";
import { ValidationError } from "./errors.ts";
import { defineRecordKind, type RecordOf } from "./records.ts";
import { isCalendarDate, parse, visibleLength } from "./schemas.ts";

const DESCRIPTION_MAX = 5000;
const METRIC_MAX = 200;

export const OUTCOME_MESSAGES = {
  dateRequired: "Escolha a data do Resultado.",
  descriptionRequired: "Descreva o impacto.",
  descriptionTooLong: `Use no máximo ${DESCRIPTION_MAX} caracteres na descrição do impacto.`,
  metricInvalid: "Escreva o número ou a métrica só com texto.",
  metricTooLong: `Use no máximo ${METRIC_MAX} caracteres no número ou métrica.`,
  deliveryIdsInvalid: "Escolha só Entregas que existem e não estão na Lixeira.",
} as const;

const blankToNull = (value: unknown) => (typeof value === "string" && value.trim() === "" ? null : value);

const OutcomeInput = z.object({
  date: z
    .string({ error: OUTCOME_MESSAGES.dateRequired })
    .refine(isCalendarDate, { error: OUTCOME_MESSAGES.dateRequired }),
  description: z
    .string({ error: OUTCOME_MESSAGES.descriptionRequired })
    .trim()
    .min(1, { error: OUTCOME_MESSAGES.descriptionRequired })
    .refine((v) => visibleLength(v) <= DESCRIPTION_MAX, { error: OUTCOME_MESSAGES.descriptionTooLong }),
  metric: z.preprocess(
    blankToNull,
    z
      .string({ error: OUTCOME_MESSAGES.metricInvalid })
      .trim()
      .refine((v) => visibleLength(v) <= METRIC_MAX, { error: OUTCOME_MESSAGES.metricTooLong })
      .nullish()
      .transform((v) => v ?? null),
  ),
  // R4: opcional (padrão []), inteiros positivos; repetidos viram um só.
  deliveryIds: z.preprocess(
    (v) => v ?? [],
    z
      .array(
        z
          .number({ error: OUTCOME_MESSAGES.deliveryIdsInvalid })
          .int({ error: OUTCOME_MESSAGES.deliveryIdsInvalid })
          .positive({ error: OUTCOME_MESSAGES.deliveryIdsInvalid })
          .max(Number.MAX_SAFE_INTEGER, { error: OUTCOME_MESSAGES.deliveryIdsInvalid }),
        { error: OUTCOME_MESSAGES.deliveryIdsInvalid },
      )
      .transform((ids) => [...new Set(ids)]),
  ),
});

/** Entrega ligada, como aparece no Resultado (só as fora da Lixeira, data mais recente primeiro). */
export type LinkedDelivery = { id: number; date: string; title: string };
/** Resultado = { id, date, description, metric, deliveries, createdAt, updatedAt } (tests/203.md). */
export type Outcome = Omit<RecordOf<typeof OutcomeInput>, "deliveryIds"> & { deliveries: LinkedDelivery[] };

const asObject = (input: unknown): object =>
  typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};

const ACTIVE_LINKS = `SELECT od.outcome_id AS outcomeId, d.id, d.date, d.title
  FROM outcome_delivery od JOIN delivery d ON d.id = od.delivery_id AND d.deleted_at IS NULL`;
const LINK_ORDER = "ORDER BY d.date DESC, d.id DESC";

export function createOutcomes(db: Database.Database) {
  const base = defineRecordKind(db, {
    table: "outcome",
    columns: [
      ["date", "date"],
      ["description", "description"],
      ["metric", "metric"],
    ],
    schema: OutcomeInput,
    orderBy: "date DESC, id DESC",
  });
  type LinkRow = LinkedDelivery & { outcomeId: number };

  // R5: a lista inteira lê as ligações numa consulta só (mais a da base: 2 no total).
  const allLinks = db.prepare<[], LinkRow>(
    `${ACTIVE_LINKS} JOIN outcome o ON o.id = od.outcome_id AND o.deleted_at IS NULL ${LINK_ORDER}`,
  );
  const linksOf = db.prepare<[number], LinkRow>(`${ACTIVE_LINKS} WHERE od.outcome_id = ? ${LINK_ORDER}`);
  const activeDeliveries = db.prepare<[string], { id: number }>(
    "SELECT id FROM delivery WHERE deleted_at IS NULL AND id IN (SELECT value FROM json_each(?))",
  );
  const unlinkActive = db.prepare<[number]>(
    `DELETE FROM outcome_delivery WHERE outcome_id = ?
     AND delivery_id IN (SELECT id FROM delivery WHERE deleted_at IS NULL)`,
  );
  const link = db.prepare<[number, number]>(
    "INSERT OR IGNORE INTO outcome_delivery (outcome_id, delivery_id) VALUES (?, ?)",
  );
  const countLinked = db.prepare<[number], { n: number }>(
    `SELECT count(*) AS n FROM outcome_delivery od JOIN outcome o ON o.id = od.outcome_id AND o.deleted_at IS NULL
     WHERE od.delivery_id = ?`,
  );

  const strip = ({ outcomeId: _, ...d }: LinkRow): LinkedDelivery => d;
  const withLinks = (item: RecordOf<typeof OutcomeInput>, rows: LinkRow[]): Outcome => {
    const { deliveryIds: _, ...rest } = item as RecordOf<typeof OutcomeInput> & { deliveryIds?: unknown };
    return { ...rest, deliveries: rows.map(strip) };
  };

  /** Valida tudo antes de gravar: formato (zod) e, depois, se cada Entrega existe fora da Lixeira (R4). */
  function deliveryIdsOf(input: unknown): number[] {
    const { deliveryIds } = parse(OutcomeInput, asObject(input));
    if (deliveryIds.length > 0 && activeDeliveries.all(JSON.stringify(deliveryIds)).length !== deliveryIds.length) {
      throw new ValidationError({ deliveryIds: OUTCOME_MESSAGES.deliveryIdsInvalid });
    }
    return deliveryIds;
  }

  const createTx = db.transaction((input: unknown): Outcome => {
    const ids = deliveryIdsOf(input);
    const item = base.create(input);
    for (const id of ids) link.run(item.id, id);
    return withLinks(item, linksOf.all(item.id));
  });

  const updateTx = db.transaction((id: number, input: unknown): Outcome | null => {
    const ids = deliveryIdsOf(input);
    const item = base.update(id, input);
    if (!item) return null;
    unlinkActive.run(id); // R3: só as ligações com Entregas ativas; as da Lixeira ficam.
    for (const deliveryId of ids) link.run(id, deliveryId);
    return withLinks(item, linksOf.all(id));
  });

  return {
    create: (input: unknown): Outcome => createTx(input),

    list(): Outcome[] {
      const items = base.list();
      const byOutcome = new Map<number, LinkRow[]>();
      for (const row of allLinks.all()) {
        const rows = byOutcome.get(row.outcomeId) ?? [];
        rows.push(row);
        byOutcome.set(row.outcomeId, rows);
      }
      return items.map((item) => withLinks(item, byOutcome.get(item.id) ?? []));
    },

    /** 604b: um Resultado com as Entregas ligadas; null se não existe ou está na Lixeira. */
    get(id: number): Outcome | null {
      const item = base.get(id);
      return item ? withLinks(item, linksOf.all(id)) : null;
    },

    /** null se o Resultado não existe ou está na Lixeira. */
    update: (id: number, input: unknown): Outcome | null => updateTx(id, input),

    remove: (id: number): boolean => base.remove(id),

    count: (): number => base.count(),

    /** Critério 7: Resultados fora da Lixeira ligados à Entrega (a confirmação de apagar mostra o número). */
    countByDelivery: (deliveryId: number): number => countLinked.get(deliveryId)?.n ?? 0,
  };
}
