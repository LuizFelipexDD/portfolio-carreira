import { join } from "node:path";
import type Database from "better-sqlite3";
import { createAppraisals, type LastAppraisal } from "./appraisal.ts";
import { type AttachmentOwner, createAttachments, withAttachment } from "./attachment.ts";
import { type BackupResult, backupDatabase } from "./backup.ts";
import { createCompetencies } from "./competency.ts";
import { withCompetencies } from "./competency-links.ts";
import { createCourses } from "./course.ts";
import { migrate, openDatabase, schemaStatus } from "./db.ts";
import { MigrationBackupError, SchemaBehindError } from "./errors.ts";
import { createFeedbacks } from "./feedback.ts";
import { mergeOutcomes } from "./outcome-merge.ts";
import { createPanel, type MonthSummary, type RecentFeedback } from "./panel.ts";
import { createPdi, localToday, type PdiSummary } from "./pdi.ts";
import { createPrepare, type Prepare, type PrepareQuery } from "./prepare.ts";
import {
  DeliveryInput,
  deliveryDetails,
  parse,
  RESULT_MAX,
  RESULT_METRIC_MAX,
  visibleLength,
  Year,
} from "./schemas.ts";
import { createTrash } from "./trash.ts";

export { APPRAISAL_MESSAGES, type Appraisal, type LastAppraisal } from "./appraisal.ts";
export {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_MESSAGES,
  ATTACHMENT_MIMES,
  AttachmentError,
  type AttachmentOwner,
  type AttachmentSummary,
} from "./attachment.ts";
export { type BackupResult, backupDirFor } from "./backup.ts";
export {
  COMPETENCY_MESSAGES,
  COMPETENCY_TYPES,
  type Competency,
  type CompetencyAction,
  type CompetencyDetail,
  type CompetencyEvidence,
  type CompetencyType,
} from "./competency.ts";
export { COURSE_MESSAGES, COURSE_STATUSES, type Course, type CourseStatus } from "./course.ts";
export {
  ConflictError,
  isConflictError,
  isValidationError,
  MigrationBackupError,
  SchemaBehindError,
  ValidationError,
} from "./errors.ts";
export {
  FEEDBACK_CONTEXTS,
  FEEDBACK_MESSAGES,
  FEEDBACK_TYPES,
  type Feedback,
  type FeedbackContext,
  type FeedbackType,
} from "./feedback.ts";
export {
  type MonthItem,
  type MonthItemKind,
  type MonthSummary,
  RECENT_FEEDBACKS_LIMIT,
  type RecentFeedback,
} from "./panel.ts";
export {
  PDI_MESSAGES,
  PDI_STATUSES,
  PDI_TERMS,
  PDI_TODO_LIMIT,
  type Pdi,
  type PdiAction,
  type PdiBlock,
  type PdiGoal,
  type PdiGoalView,
  type PdiSummary,
  type PdiTerm,
  type PdiTodo,
} from "./pdi.ts";
export {
  PREPARE_MESSAGES,
  PREPARE_PERIODS,
  type Prepare,
  type PrepareAction,
  type PrepareAppraisal,
  type PrepareCourse,
  type PrepareDelivery,
  type PrepareFeedback,
  type PreparePeriod,
  type PrepareQuery,
} from "./prepare.ts";
export { MESSAGES } from "./schemas.ts";
export { TRASH_RETENTION_DAYS, type TrashItem, type TrashKind } from "./trash.ts";

/** Valida um ano vindo de fora (ex.: ?year= da URL). Lança ValidationError em fields.year. */
export const parseYear = (value: unknown): number => parse(Year, value, "year");

/** Entrega (GLOSSARY). */
export type Delivery = {
  id: number;
  date: string;
  title: string;
  whatWasDone: string | null;
  valueDelivered: string | null;
  challenges: string | null;
  howSolved: string | null;
  /** 702: o Resultado da Entrega (texto e número ou métrica), ou null. */
  result: string | null;
  resultMetric: string | null;
  /** Nomes das Competências ligadas, em ordem alfabética (ticket 601b). */
  competencies: string[];
  createdAt: string;
  updatedAt: string;
};

/**
 * pdi não segue o ano: é o PDI ativo de agora (ticket 103). Fica fora de counters de propósito.
 * feedbacks conta tudo fora da Lixeira, sem filtro de ano (ticket 201, R5); só deliveries segue o ano.
 * coursesCompleted: Cursos Concluídos fora da Lixeira, também sem filtro de ano (ticket 202, R6).
 */
export type Dashboard = {
  counters: { deliveries: number; feedbacks: number; coursesCompleted: number };
  pdi: PdiSummary;
  /** Ticket 403: os 12 meses do ano escolhido, de janeiro a dezembro, sem a Lixeira. */
  months: MonthSummary[];
  /** Ticket 403: os 5 Feedbacks mais recentes, sem filtro de ano. */
  recentFeedbacks: RecentFeedback[];
  /** Ticket 602: a 1ª Avaliação da lista (ciclo e conceito), sem filtro de ano; null sem nenhuma. */
  lastAppraisal: LastAppraisal | null;
};

export type ListOptions = { year?: number };

type DeliveryRow = {
  id: number;
  date: string;
  title: string;
  what_was_done: string | null;
  value_delivered: string | null;
  challenges: string | null;
  how_solved: string | null;
  result: string | null;
  result_metric: string | null;
  created_at: string;
  updated_at: string;
};

const DELIVERY_COLUMNS =
  "id, date, title, what_was_done, value_delivered, challenges, how_solved, result, result_metric, created_at, updated_at";

const toDelivery = (row: DeliveryRow): Omit<Delivery, "competencies"> => ({
  id: row.id,
  date: row.date,
  title: row.title,
  whatWasDone: row.what_was_done,
  valueDelivered: row.value_delivered,
  challenges: row.challenges,
  howSolved: row.how_solved,
  result: row.result,
  resultMetric: row.result_metric,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Qualquer coisa que não seja um objeto simples (array, texto, null) vira {}, e cai nas mensagens em português dos campos. */
const asObject = (input: unknown): object =>
  typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};

/** Intervalo AAAA-MM-DD do ano, para filtrar por date (texto ordenável). */
const yearRange = (year: number) => ({ from: `${year}-01-01`, to: `${year}-12-31` });

/**
 * Quem pode migrar (ADR 0007). "apply": migra tudo sem cópia; só quem pede (seed.ts de dev e testes).
 * "new-database-only": só um banco novo (versão 0); banco com dados atrás do código é recusado. É o padrão.
 * O servidor usa openPortfolioForServer, que faz a cópia antes.
 */
export type MigrationPolicy = "apply" | "new-database-only";

export type OpenOptions = {
  dataDir: string;
  migration?: MigrationPolicy;
  /** Fuso do "hoje" que decide a Ação atrasada. Padrão: TZ do processo. */
  timeZone?: string;
};

/** Abre o Portfólio de Carreira na pasta de dados. Único ponto que toca no banco (ARCHITECTURE, regra 1). */
export function openPortfolio({ dataDir, migration = "new-database-only", timeZone }: OpenOptions) {
  const db = openDatabase(dataDir);
  try {
    const { current, latest, pending } = schemaStatus(db);
    if (pending && current >= 1 && migration === "new-database-only") throw new SchemaBehindError(current, latest);
    migrate(db);
  } catch (error) {
    db.close();
    throw error;
  }
  return portfolioOn(db, dataDir, timeZone);
}

/**
 * Abertura do servidor (ADR 0007): com o banco na versão ≥ 1 e migração pendente, faz a cópia antes,
 * com a versão antiga no manifest, e só então migra. Se a cópia falhar, lança MigrationBackupError sem tocar no banco.
 * preMigrationBackup: a cópia feita antes de migrar (vale como a cópia da partida), ou null.
 */
export async function openPortfolioForServer({
  dataDir,
  backupDir,
  now,
  timeZone,
}: {
  dataDir: string;
  backupDir?: string;
  now: Date;
  timeZone?: string;
}): Promise<{ portfolio: Portfolio; preMigrationBackup: BackupResult | null }> {
  const db = openDatabase(dataDir);
  let preMigrationBackup: BackupResult | null = null;
  try {
    const { current, pending } = schemaStatus(db);
    // 702 (ADR 0011): Resultado ainda não fundido num banco já migrado (volta ao M5) também pede a cópia antes.
    const unmerged =
      current >= 11 &&
      db.prepare("SELECT 1 FROM outcome WHERE merged_at IS NULL AND deleted_at IS NULL LIMIT 1").get() !== undefined;
    if ((pending && current >= 1) || unmerged) {
      if (backupDir === undefined) throw new MigrationBackupError(new Error("não há pasta de backups definida."));
      try {
        preMigrationBackup = await backupDatabase(db, backupDir, now, {
          attachmentsFrom: join(dataDir, "attachments"),
        });
      } catch (error) {
        throw new MigrationBackupError(error);
      }
    }
    migrate(db);
    mergeOutcomes(db, now);
  } catch (error) {
    db.close();
    throw error;
  }
  return { portfolio: portfolioOn(db, dataDir, timeZone), preMigrationBackup };
}

function portfolioOn(db: Database.Database, dataDir: string, timeZone?: string) {
  const insert = db.prepare<unknown[], DeliveryRow>(
    `INSERT INTO delivery (date, title, what_was_done, value_delivered, challenges, how_solved, result, result_metric, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${DELIVERY_COLUMNS}`,
  );
  const listAll = db.prepare<[], DeliveryRow>(
    `SELECT ${DELIVERY_COLUMNS} FROM delivery
     WHERE deleted_at IS NULL ORDER BY date DESC, id DESC`,
  );
  const listByYear = db.prepare<[string, string], DeliveryRow>(
    `SELECT ${DELIVERY_COLUMNS} FROM delivery
     WHERE deleted_at IS NULL AND date BETWEEN ? AND ? ORDER BY date DESC, id DESC`,
  );
  const getOne = db.prepare<[number], DeliveryRow>(
    `SELECT ${DELIVERY_COLUMNS} FROM delivery WHERE id = ? AND deleted_at IS NULL`,
  );
  const countByYear = db.prepare<[string, string], { n: number }>(
    "SELECT count(*) AS n FROM delivery WHERE deleted_at IS NULL AND date BETWEEN ? AND ?",
  );
  const markDeleted = db.prepare<[string, string, number]>(
    "UPDATE delivery SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
  );
  // Cada campo opcional vem com uma chave "mudou?": ausente ao editar mantém o que estava gravado.
  const updateActive = db.prepare<unknown[], DeliveryRow>(
    `UPDATE delivery SET date = ?, title = ?,
       what_was_done = CASE WHEN ? THEN ? ELSE what_was_done END,
       value_delivered = CASE WHEN ? THEN ? ELSE value_delivered END,
       challenges = CASE WHEN ? THEN ? ELSE challenges END,
       how_solved = CASE WHEN ? THEN ? ELSE how_solved END,
       result = CASE WHEN ? THEN ? ELSE result END,
       result_metric = CASE WHEN ? THEN ? ELSE result_metric END,
       updated_at = ? WHERE id = ? AND deleted_at IS NULL
     RETURNING ${DELIVERY_COLUMNS}`,
  );
  const storedResult = db.prepare<[number], { result: string | null; result_metric: string | null }>(
    "SELECT result, result_metric FROM delivery WHERE id = ?",
  );
  /** 702: ao editar, o limite do Resultado é o maior entre o normal e o tamanho gravado (texto fundido longo não é cortado). */
  const readDelivery = (input: unknown, id?: number) => {
    const data = asObject(input);
    const stored = id === undefined ? undefined : storedResult.get(id);
    const limits = {
      result: Math.max(RESULT_MAX, stored?.result ? visibleLength(stored.result) : 0),
      resultMetric: Math.max(RESULT_METRIC_MAX, stored?.result_metric ? visibleLength(stored.result_metric) : 0),
    };
    return { ...parse(DeliveryInput, data), ...parse(deliveryDetails(limits), data) };
  };
  const DETAIL_FIELDS = ["whatWasDone", "valueDelivered", "challenges", "howSolved", "result", "resultMetric"] as const;

  const deliveryRecords = {
    create(input: unknown) {
      const d = readDelivery(input);
      const now = new Date().toISOString();
      const row = insert.get(d.date, d.title, ...DETAIL_FIELDS.map((f) => d[f] ?? null), now, now);
      if (!row) throw new Error("A Entrega não foi gravada.");
      return toDelivery(row);
    },

    list(options: ListOptions = {}) {
      if (options.year === undefined) return listAll.all().map(toDelivery);
      const { from, to } = yearRange(parse(Year, options.year, "year"));
      return listByYear.all(from, to).map(toDelivery);
    },

    /** Uma Entrega fora da Lixeira, ou null (604). */
    get(id: number) {
      const row = getOne.get(id);
      return row ? toDelivery(row) : null;
    },

    /** Apagar nunca apaga: só preenche deleted_at (Lixeira, ARCHITECTURE regra 4). */
    remove(id: number): boolean {
      const now = new Date().toISOString();
      return markDeleted.run(now, now, id).changes > 0;
    },

    /** Edita título, data e o que vier dos campos opcionais. null se a Entrega não existe ou está na Lixeira (só leitura). */
    update(id: number, input: unknown) {
      const d = readDelivery(input, id);
      const changes = DETAIL_FIELDS.flatMap((f) => [d[f] === undefined ? 0 : 1, d[f] ?? null]);
      const row = updateActive.get(d.date, d.title, ...changes, new Date().toISOString(), id);
      return row ? toDelivery(row) : null;
    },
  };
  /** Entregas com os 4 campos do Brief e as etiquetas de Competência (ticket 601b). */
  const deliveries = withCompetencies(db, deliveryRecords, "delivery_competency", "delivery_id", readDelivery);

  const pdi = createPdi(db, { today: () => localToday(timeZone) });
  /** Feedbacks (ticket 201), na base comum de records.ts. */
  const feedbacks = createFeedbacks(db);
  /** Anexos do Curso e da Avaliação (ticket 603a, ADR 0009). */
  const attachments = createAttachments(db, dataDir);
  /** Cursos (ticket 202), na mesma base, com o resumo do anexo (603a). */
  const courses = withAttachments(createCourses(db), attachments, "course");
  /** Conta do Painel mês a mês e Feedbacks recentes (ticket 403). */
  const panel = createPanel(db);
  /** Avaliações (ticket 602), na base comum de records.ts. */
  const appraisals = withAttachments(createAppraisals(db), attachments, "appraisal");
  /** "Preparar 1:1" (ticket 801): só leitura. */
  const preparer = createPrepare(db);

  return {
    deliveries,
    feedbacks,
    courses,
    /** Competências com evidências por ligação (ticket 601a). */
    competencies: createCompetencies(db),
    appraisals,
    /** Anexos (ticket 603a). A limpeza de soltos só pelo servidor, na partida, depois da cópia e da Lixeira. */
    attachments,

    /** Lixeira (ADR 0002). purge só pelo servidor, na partida, depois da cópia (ticket 101). */
    trash: createTrash(db),
    /** PDI com os 3 blocos e as Ações (ticket 102). */
    pdi,

    dashboard(year: number): Dashboard {
      const { from, to } = yearRange(parse(Year, year, "year"));
      return {
        counters: {
          deliveries: countByYear.get(from, to)?.n ?? 0,
          feedbacks: feedbacks.count(),
          coursesCompleted: courses.countCompleted(),
        },
        pdi: pdi.summary(),
        months: panel.months(year),
        recentFeedbacks: panel.recentFeedbacks(),
        lastAppraisal: appraisals.last(),
      };
    },

    /** Ticket 801 · O período pedido (ou o padrão) e o que aconteceu nele. today só nos testes. */
    prepare(query: PrepareQuery = {}, today: string = localToday(timeZone)): Prepare {
      return preparer.read(query, today);
    },

    /** Backup em backupDir/AAAA-MM-DD_HHMMSS/ (ADR 0003). Mantém os 30 mais recentes. */
    backup(backupDir: string, options: { now?: Date; keep?: number } = {}): Promise<BackupResult> {
      return backupDatabase(db, backupDir, options.now ?? new Date(), {
        attachmentsFrom: join(dataDir, "attachments"),
        ...(options.keep === undefined ? {} : { keep: options.keep }),
      });
    },

    close(): void {
      if (db.open) db.close();
    },
  };
}

export type Portfolio = ReturnType<typeof portfolioOn>;

/** 603a: a lista, o criar e o editar do Curso e da Avaliação trazem `attachment` (nome, tipo e tamanho, ou null). */
function withAttachments<
  T extends { id: number },
  K extends {
    list(): T[];
    get(id: number): T | null;
    create(input: unknown): T;
    update(id: number, input: unknown): T | null;
  },
>(kind: K, attachments: ReturnType<typeof createAttachments>, owner: AttachmentOwner) {
  const one = (item: T) => ({ ...item, attachment: attachments.summaries(owner).get(item.id) ?? null });
  return {
    ...kind,
    list: () => withAttachment(kind.list(), attachments.summaries(owner)),
    get: (id: number) => {
      const item = kind.get(id);
      return item ? one(item) : null;
    },
    create: (input: unknown) => one(kind.create(input)),
    update: (id: number, input: unknown) => {
      const item = kind.update(id, input);
      return item ? one(item) : null;
    },
  };
}
