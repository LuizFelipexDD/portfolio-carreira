import { join } from "node:path";
import type Database from "better-sqlite3";
import { createAppraisals, type LastAppraisal } from "./appraisal.ts";
import { type AttachmentOwner, createAttachments, withAttachment } from "./attachment.ts";
import { type BackupResult, backupDatabase } from "./backup.ts";
import { createCompetencies } from "./competency.ts";
import { createCourses } from "./course.ts";
import { migrate, openDatabase, schemaStatus } from "./db.ts";
import { MigrationBackupError, SchemaBehindError } from "./errors.ts";
import { createFeedbacks } from "./feedback.ts";
import { createOutcomes } from "./outcome.ts";
import { createPanel, type MonthSummary, type RecentFeedback } from "./panel.ts";
import { createPdi, localToday, type PdiSummary } from "./pdi.ts";
import { DeliveryInput, parse, Year } from "./schemas.ts";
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
export { type LinkedDelivery, OUTCOME_MESSAGES, type Outcome } from "./outcome.ts";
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
export { MESSAGES } from "./schemas.ts";
export { TRASH_RETENTION_DAYS, type TrashItem, type TrashKind } from "./trash.ts";

/** Valida um ano vindo de fora (ex.: ?year= da URL). Lança ValidationError em fields.year. */
export const parseYear = (value: unknown): number => parse(Year, value, "year");

/** Entrega (GLOSSARY). */
export type Delivery = {
  id: number;
  date: string;
  title: string;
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

type DeliveryRow = { id: number; date: string; title: string; created_at: string; updated_at: string };

const toDelivery = (row: DeliveryRow): Delivery => ({
  id: row.id,
  date: row.date,
  title: row.title,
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
    if (pending && current >= 1) {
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
  } catch (error) {
    db.close();
    throw error;
  }
  return { portfolio: portfolioOn(db, dataDir, timeZone), preMigrationBackup };
}

function portfolioOn(db: Database.Database, dataDir: string, timeZone?: string) {
  const insert = db.prepare<[string, string, string, string], DeliveryRow>(
    `INSERT INTO delivery (date, title, created_at, updated_at) VALUES (?, ?, ?, ?)
     RETURNING id, date, title, created_at, updated_at`,
  );
  const listAll = db.prepare<[], DeliveryRow>(
    `SELECT id, date, title, created_at, updated_at FROM delivery
     WHERE deleted_at IS NULL ORDER BY date DESC, id DESC`,
  );
  const listByYear = db.prepare<[string, string], DeliveryRow>(
    `SELECT id, date, title, created_at, updated_at FROM delivery
     WHERE deleted_at IS NULL AND date BETWEEN ? AND ? ORDER BY date DESC, id DESC`,
  );
  const countByYear = db.prepare<[string, string], { n: number }>(
    "SELECT count(*) AS n FROM delivery WHERE deleted_at IS NULL AND date BETWEEN ? AND ?",
  );
  const markDeleted = db.prepare<[string, string, number]>(
    "UPDATE delivery SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
  );
  const updateActive = db.prepare<[string, string, string, number], DeliveryRow>(
    `UPDATE delivery SET date = ?, title = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL
     RETURNING id, date, title, created_at, updated_at`,
  );

  const deliveries = {
    create(input: unknown): Delivery {
      const { date, title } = parse(DeliveryInput, asObject(input));
      const now = new Date().toISOString();
      const row = insert.get(date, title, now, now);
      if (!row) throw new Error("A Entrega não foi gravada.");
      return toDelivery(row);
    },

    list(options: ListOptions = {}): Delivery[] {
      if (options.year === undefined) return listAll.all().map(toDelivery);
      const { from, to } = yearRange(parse(Year, options.year, "year"));
      return listByYear.all(from, to).map(toDelivery);
    },

    /** Apagar nunca apaga: só preenche deleted_at (Lixeira, ARCHITECTURE regra 4). */
    remove(id: number): boolean {
      const now = new Date().toISOString();
      return markDeleted.run(now, now, id).changes > 0;
    },

    /** Edita título e data. null se a Entrega não existe ou está na Lixeira (só leitura). */
    update(id: number, input: unknown): Delivery | null {
      const { date, title } = parse(DeliveryInput, asObject(input));
      const row = updateActive.get(date, title, new Date().toISOString(), id);
      return row ? toDelivery(row) : null;
    },
  };

  const pdi = createPdi(db, { today: () => localToday(timeZone) });
  /** Feedbacks (ticket 201), na base comum de records.ts. */
  const feedbacks = createFeedbacks(db);
  /** Anexos do Curso e da Avaliação (ticket 603a, ADR 0009). */
  const attachments = createAttachments(db, dataDir);
  /** Cursos (ticket 202), na mesma base, com o resumo do anexo (603a). */
  const courses = withAttachments(createCourses(db), attachments, "course");
  /** Resultados ligados a Entregas (ticket 203), na mesma base mais a ligação. */
  const outcomes = createOutcomes(db);
  /** Conta do Painel mês a mês e Feedbacks recentes (ticket 403). */
  const panel = createPanel(db);
  /** Avaliações (ticket 602), na base comum de records.ts. */
  const appraisals = withAttachments(createAppraisals(db), attachments, "appraisal");

  return {
    deliveries,
    feedbacks,
    courses,
    outcomes,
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

    /** Backup em backupDir/AAAA-MM-DD_HHMMSS/ (ADR 0003). Mantém os 30 mais recentes. */
    backup(backupDir: string, options: { now?: Date } = {}): Promise<BackupResult> {
      return backupDatabase(db, backupDir, options.now ?? new Date(), {
        attachmentsFrom: join(dataDir, "attachments"),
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
  K extends { list(): T[]; create(input: unknown): T; update(id: number, input: unknown): T | null },
>(kind: K, attachments: ReturnType<typeof createAttachments>, owner: AttachmentOwner) {
  const one = (item: T) => ({ ...item, attachment: attachments.summaries(owner).get(item.id) ?? null });
  return {
    ...kind,
    list: () => withAttachment(kind.list(), attachments.summaries(owner)),
    create: (input: unknown) => one(kind.create(input)),
    update: (id: number, input: unknown) => {
      const item = kind.update(id, input);
      return item ? one(item) : null;
    },
  };
}
