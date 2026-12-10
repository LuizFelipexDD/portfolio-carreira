// Ticket 403 · Conta do Painel "Seu ano, mês a mês" e "Feedbacks recentes". Uma conta só, no core: a tela só mostra.
// Conta pela data de cada registro; Curso pela data de conclusão (Em andamento não entra). Lixeira não entra.
import type Database from "better-sqlite3";
import type { FeedbackType } from "./feedback.ts";

export type MonthItemKind = "delivery" | "outcome" | "feedback" | "course";

/** Um registro do mês: tipo, texto curto (título, descrição, o que foi dito ou nome) e dia AAAA-MM-DD. */
export type MonthItem = { kind: MonthItemKind; id: number; date: string; text: string };

export type MonthSummary = {
  /** 1 a 12. */
  month: number;
  total: number;
  deliveries: number;
  outcomes: number;
  feedbacks: number;
  courses: number;
  /** Do mais recente ao mais antigo. */
  items: MonthItem[];
};

export type RecentFeedback = { id: number; date: string; type: FeedbackType; giver: string | null; said: string };

export const RECENT_FEEDBACKS_LIMIT = 5;

type Row = { kind: MonthItemKind; id: number; date: string; text: string };

const COUNT_KEY: Record<MonthItemKind, "deliveries" | "outcomes" | "feedbacks" | "courses"> = {
  delivery: "deliveries",
  outcome: "outcomes",
  feedback: "feedbacks",
  course: "courses",
};

export function createPanel(db: Database.Database) {
  const yearItems = db.prepare<{ from: string; to: string }, Row>(
    `SELECT 'delivery' AS kind, id, date, title AS text FROM delivery
       WHERE deleted_at IS NULL AND date BETWEEN @from AND @to
     UNION ALL SELECT 'outcome', id, date, description FROM outcome
       WHERE deleted_at IS NULL AND date BETWEEN @from AND @to
     UNION ALL SELECT 'feedback', id, date, said FROM feedback
       WHERE deleted_at IS NULL AND date BETWEEN @from AND @to
     UNION ALL SELECT 'course', id, completed_on, name FROM course
       WHERE deleted_at IS NULL AND status = 'completed' AND completed_on BETWEEN @from AND @to
     ORDER BY date DESC, kind, id DESC`,
  );
  const recent = db.prepare<[number], RecentFeedback>(
    `SELECT id, date, type, giver, said FROM feedback WHERE deleted_at IS NULL
     ORDER BY date DESC, id DESC LIMIT ?`,
  );

  return {
    /** Os 12 meses do ano, de janeiro a dezembro, sempre todos (mês vazio com total 0). */
    months(year: number): MonthSummary[] {
      const months: MonthSummary[] = Array.from({ length: 12 }, (_, i) => ({
        month: i + 1,
        total: 0,
        deliveries: 0,
        outcomes: 0,
        feedbacks: 0,
        courses: 0,
        items: [],
      }));
      for (const row of yearItems.all({ from: `${year}-01-01`, to: `${year}-12-31` })) {
        const month = months[Number(row.date.slice(5, 7)) - 1];
        if (!month) continue;
        month.total += 1;
        month[COUNT_KEY[row.kind]] += 1;
        month.items.push({ kind: row.kind, id: row.id, date: row.date, text: row.text });
      }
      return months;
    },

    /** Os 5 Feedbacks mais recentes, sem filtro de ano. */
    recentFeedbacks(): RecentFeedback[] {
      return recent.all(RECENT_FEEDBACKS_LIMIT);
    },
  };
}
