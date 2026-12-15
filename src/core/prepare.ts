// Ticket 801 · "Preparar 1:1": o período e o que aconteceu nele. Só lê; a tela não faz conta (docs/specs/M8.md).
// Datas AAAA-MM-DD, inclusivas nas duas pontas. Contas de datas só em UTC sobre AAAA-MM-DD (o dia não muda com o fuso).
import type Database from "better-sqlite3";
import { APPRAISAL_MESSAGES } from "./appraisal.ts";
import { ValidationError } from "./errors.ts";
import type { FeedbackContext } from "./feedback.ts";
import type { PdiTerm } from "./pdi.ts";
import { isCalendarDate } from "./schemas.ts";

export const PREPARE_PERIODS = ["since-appraisal", "last-3-months", "appraisal", "dates"] as const;
export type PreparePeriod = (typeof PREPARE_PERIODS)[number];

export const PREPARE_MESSAGES = {
  periodInvalid: "Escolha um dos períodos.",
  appraisalChoose: "Escolha uma Avaliação.",
  appraisalNoDates: "Esta Avaliação não tem as datas “De” e “Até”.",
  dateInvalid: APPRAISAL_MESSAGES.dateInvalid,
  rangeInverted: APPRAISAL_MESSAGES.rangeInverted,
} as const;

/** Avaliação na escolha "Uma Avaliação": sem "De" ou sem "Até", aparece desativada. */
export type PrepareAppraisal = { id: number; cycle: string; from: string | null; to: string | null };

export type PrepareDelivery = {
  id: number;
  date: string;
  title: string;
  result: string | null;
  resultMetric: string | null;
};

export type PrepareFeedback = {
  id: number;
  date: string;
  title: string | null;
  context: FeedbackContext | null;
  giver: string | null;
  said: string;
};

/** 802 · Curso concluído no período (pela data de conclusão). */
export type PrepareCourse = { id: number; name: string; institution: string | null; completedOn: string };

/** 802 · Ação do PDI feita no período (pela data em que passou a Feita), com o texto e o prazo do Objetivo. */
export type PrepareAction = { id: number; title: string; goalText: string; term: PdiTerm; doneOn: string };

export type Prepare = {
  period: {
    kind: PreparePeriod;
    from: string;
    to: string;
    /** Avaliação usada ("desde a última" ou "Uma Avaliação"); null nos outros. */
    appraisalId: number | null;
    /** "De 1 de julho a 14 de dezembro de 2026" (o aviso do leitor de tela usa só as datas). */
    range: string;
    /** "De 1 de julho a 14 de dezembro de 2026, desde a Avaliação 2026-S1." */
    label: string;
  };
  /** false quando nenhuma Avaliação tem "Até" antes de hoje: "Desde a última Avaliação" fica desativada. */
  sinceAppraisalAvailable: boolean;
  /** Da mais recente para a mais antiga (mesma ordem da tela Avaliações). */
  appraisals: PrepareAppraisal[];
  deliveries: PrepareDelivery[];
  praises: PrepareFeedback[];
  improvements: PrepareFeedback[];
  /** 802: da mais recente para a mais antiga. */
  courses: PrepareCourse[];
  actions: PrepareAction[];
  counts: { deliveries: number; praises: number; improvements: number; courses: number; actions: number };
  /** 802: Cursos concluídos sem data de conclusão, fora da Lixeira, em qualquer período (ficam de fora da lista). */
  coursesWithoutDate: number;
  /** 802: Ações Feitas sem data (feitas antes da 0012), fora da Lixeira, em qualquer período. */
  actionsWithoutDate: number;
};

/** O que vem da URL: ?period=&appraisalId=&from=&to= (tudo opcional; sem period, o padrão). */
export type PrepareQuery = { period?: unknown; appraisalId?: unknown; from?: unknown; to?: unknown };

type DeliveryRow = { id: number; date: string; title: string; result: string | null; result_metric: string | null };
type FeedbackRow = PrepareFeedback & { type: "praise" | "improvement" };
type CourseRow = { id: number; name: string; institution: string | null; completed_on: string };
type ActionRow = { id: number; title: string; goal_text: string; term: PdiTerm; done_on: string };
type AppraisalRow = { id: number; cycle: string; period_start: string | null; period_end: string | null };

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isoOf = (date: Date) => date.toISOString().slice(0, 10);

/** Dia seguinte, em AAAA-MM-DD. */
export function nextDay(iso: string): string {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + 1);
  return isoOf(d);
}

/** Mesmo dia 3 meses antes; dia que não existe no mês (31) vira o último dia dele. */
export function threeMonthsBefore(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number) as [number, number, number];
  const first = new Date(Date.UTC(year, month - 1 - 3, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, lastDay));
  return isoOf(first);
}

const dayMonth = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" });
const dayMonthYear = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "De 1 de julho a 14 de dezembro de 2026" (ano nas duas pontas quando muda). */
export function periodRange(from: string, to: string): string {
  const start = from.slice(0, 4) === to.slice(0, 4) ? dayMonth.format(utc(from)) : dayMonthYear.format(utc(from));
  return `De ${start} a ${dayMonthYear.format(utc(to))}`;
}

function reason(kind: PreparePeriod, cycle: string | null): string {
  if (kind === "since-appraisal") return `desde a Avaliação ${cycle}`;
  if (kind === "appraisal") return `o período da Avaliação ${cycle}`;
  if (kind === "last-3-months") return "os últimos 3 meses";
  return "as datas que você escolheu";
}

const fail = (field: string, message: string): never => {
  throw new ValidationError({ [field]: message });
};

const dateField = (value: unknown, field: "from" | "to"): string =>
  typeof value === "string" && isCalendarDate(value) ? value : fail(field, PREPARE_MESSAGES.dateInvalid);

export function createPrepare(db: Database.Database) {
  const appraisalRows = db.prepare<[], AppraisalRow>(
    `SELECT id, cycle, period_start, period_end FROM appraisal WHERE deleted_at IS NULL
     ORDER BY COALESCE(period_end, period_start, substr(created_at, 1, 10)) DESC, id DESC`,
  );
  const deliveryRows = db.prepare<{ from: string; to: string }, DeliveryRow>(
    `SELECT id, date, title, result, result_metric FROM delivery
     WHERE deleted_at IS NULL AND date BETWEEN @from AND @to ORDER BY date DESC, id DESC`,
  );
  const feedbackRows = db.prepare<{ from: string; to: string }, FeedbackRow>(
    `SELECT id, date, type, title, context, giver, said FROM feedback
     WHERE deleted_at IS NULL AND date BETWEEN @from AND @to ORDER BY date DESC, id DESC`,
  );
  // 802: Curso concluído pela data de conclusão; Ação pela data em que passou a Feita, exigindo status done
  // (a versão antiga muda a situação sem limpar a data). Ação e Objetivo fora da Lixeira.
  const courseRows = db.prepare<{ from: string; to: string }, CourseRow>(
    `SELECT id, name, institution, completed_on FROM course
     WHERE deleted_at IS NULL AND status = 'completed' AND completed_on BETWEEN @from AND @to
     ORDER BY completed_on DESC, id DESC`,
  );
  const coursesWithoutDate = db.prepare<[], { n: number }>(
    `SELECT count(*) AS n FROM course WHERE deleted_at IS NULL AND status = 'completed' AND completed_on IS NULL`,
  );
  const ACTIVE_ACTION = "a.deleted_at IS NULL AND g.deleted_at IS NULL AND a.status = 'done'";
  const actionRows = db.prepare<{ from: string; to: string }, ActionRow>(
    `SELECT a.id, a.title, g.text AS goal_text, a.term, a.done_on
     FROM pdi_action a JOIN pdi_goal g ON g.id = a.goal_id
     WHERE ${ACTIVE_ACTION} AND a.done_on BETWEEN @from AND @to ORDER BY a.done_on DESC, a.id DESC`,
  );
  const actionsWithoutDate = db.prepare<[], { n: number }>(
    `SELECT count(*) AS n FROM pdi_action a JOIN pdi_goal g ON g.id = a.goal_id
     WHERE ${ACTIVE_ACTION} AND a.done_on IS NULL`,
  );

  return {
    /** O período pedido (ou o padrão) e as Entregas e os Feedbacks dele, fora da Lixeira. Lança ValidationError. */
    read(query: PrepareQuery, today: string): Prepare {
      const appraisals = appraisalRows
        .all()
        .map((a) => ({ id: a.id, cycle: a.cycle, from: a.period_start, to: a.period_end }));
      // "Desde a última Avaliação": dia seguinte ao maior "Até" antes de hoje.
      const last = appraisals
        .filter((a): a is PrepareAppraisal & { to: string } => a.to !== null && a.to < today)
        .reduce<(PrepareAppraisal & { to: string }) | null>((best, a) => (best && best.to >= a.to ? best : a), null);

      // Sem period, mas com "De" ou "Até": as datas escolhidas (contrato do 802: prepare({ from, to })).
      const requested =
        query.period ?? (query.from !== undefined || query.to !== undefined ? "dates" : "since-appraisal");
      if (!(PREPARE_PERIODS as readonly unknown[]).includes(requested)) fail("period", PREPARE_MESSAGES.periodInvalid);
      // Sem Avaliação com "Até", o padrão vira os últimos 3 meses.
      const kind: PreparePeriod =
        requested === "since-appraisal" && !last ? "last-3-months" : (requested as PreparePeriod);

      let from = threeMonthsBefore(today);
      let to = today;
      let chosen: PrepareAppraisal | null = null;
      if (kind === "since-appraisal" && last) {
        chosen = last;
        from = nextDay(last.to);
      } else if (kind === "appraisal") {
        const id = Number(query.appraisalId);
        chosen = appraisals.find((a) => a.id === id) ?? fail("appraisalId", PREPARE_MESSAGES.appraisalChoose);
        if (!chosen.from || !chosen.to) fail("appraisalId", PREPARE_MESSAGES.appraisalNoDates);
        from = chosen.from as string;
        to = chosen.to as string;
      } else if (kind === "dates") {
        from = dateField(query.from, "from");
        to = dateField(query.to, "to");
        if (to < from) fail("to", PREPARE_MESSAGES.rangeInverted);
      }

      const deliveries = deliveryRows.all({ from, to }).map((d) => ({
        id: d.id,
        date: d.date,
        title: d.title,
        result: d.result,
        resultMetric: d.result_metric,
      }));
      const feedbacks = feedbackRows.all({ from, to });
      const strip = ({ type: _type, ...f }: FeedbackRow): PrepareFeedback => f;
      const praises = feedbacks.filter((f) => f.type === "praise").map(strip);
      const improvements = feedbacks.filter((f) => f.type === "improvement").map(strip);

      const courses = courseRows.all({ from, to }).map((c) => ({
        id: c.id,
        name: c.name,
        institution: c.institution,
        completedOn: c.completed_on,
      }));
      const actions = actionRows.all({ from, to }).map((a) => ({
        id: a.id,
        title: a.title,
        goalText: a.goal_text,
        term: a.term,
        doneOn: a.done_on,
      }));

      const range = periodRange(from, to);
      return {
        period: {
          kind,
          from,
          to,
          appraisalId: chosen?.id ?? null,
          range,
          label: `${range}, ${reason(kind, chosen?.cycle ?? null)}.`,
        },
        sinceAppraisalAvailable: last !== null,
        appraisals,
        deliveries,
        praises,
        improvements,
        courses,
        actions,
        counts: {
          deliveries: deliveries.length,
          praises: praises.length,
          improvements: improvements.length,
          courses: courses.length,
          actions: actions.length,
        },
        coursesWithoutDate: coursesWithoutDate.get()?.n ?? 0,
        actionsWithoutDate: actionsWithoutDate.get()?.n ?? 0,
      };
    },
  };
}
