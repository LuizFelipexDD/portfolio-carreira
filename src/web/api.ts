// Chamadas à API do próprio sistema (mesma origem). Tipos espelham as respostas de src/server.

export type Delivery = {
  id: number;
  date: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  /** Ticket 601b: campos do Brief (opcionais) e nomes das Competências ligadas, em ordem alfabética. */
  whatWasDone?: string | null;
  valueDelivered?: string | null;
  challenges?: string | null;
  howSolved?: string | null;
  /** 702: o Resultado da Entrega e o número ou métrica (opcionais). */
  result?: string | null;
  resultMetric?: string | null;
  competencies?: string[];
};
/** Corpo de gravar uma Entrega (601b: os 4 campos e as etiquetas são opcionais). */
export type DeliveryInput = {
  date: string;
  title: string;
  whatWasDone?: string | null;
  valueDelivered?: string | null;
  challenges?: string | null;
  howSolved?: string | null;
  result?: string | null;
  resultMetric?: string | null;
  competencies?: string[];
};
/** pdi: contas de cada bloco e o checklist "O que fazer", prontos do core (ticket 103). */
export type Dashboard = {
  year: number;
  counters: { deliveries: number; feedbacks: number; coursesCompleted: number };
  pdi: PdiSummary;
  /** Ticket 403: os 12 meses do ano, prontos do core (a tela não conta nada). */
  months: MonthSummary[];
  /** Ticket 403: os 5 Feedbacks mais recentes, sem filtro de ano. */
  recentFeedbacks: RecentFeedback[];
  /** Ticket 602: a última Avaliação (ciclo e conceito), sem filtro de ano; null sem nenhuma. */
  lastAppraisal: { cycle: string; grade: string | null } | null;
};
export type MonthItemKind = "delivery" | "feedback" | "course";
export type MonthSummary = {
  month: number;
  total: number;
  deliveries: number;
  feedbacks: number;
  courses: number;
  items: { kind: MonthItemKind; id: number; date: string; text: string }[];
};
export type RecentFeedback = {
  id: number;
  date: string;
  type: "praise" | "improvement";
  title: string | null;
  context: "one_on_one" | "appraisal" | "informal" | null;
  giver: string | null;
  said: string;
};
/** Mensagem em português por campo, como o core devolve (400 { fields }). */
export type FieldErrors = Partial<Record<string, string>>;

export class ApiError extends Error {
  readonly fields: FieldErrors;
  constructor(message: string, fields: FieldErrors = {}) {
    super(message);
    this.fields = fields;
  }
}

const OFFLINE = "Não foi possível falar com o Portfólio de Carreira. Confira se ele está ligado e tente de novo.";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError(OFFLINE);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.message ?? OFFLINE, body?.fields ?? {});
  return body as T;
}

export const api = {
  dashboard: (year?: number) =>
    request<Dashboard>(year === undefined ? "/api/dashboard" : `/api/dashboard?year=${encodeURIComponent(year)}`),
  deliveries: () => request<Delivery[]>("/api/deliveries"),
  createDelivery: (input: DeliveryInput) =>
    request<Delivery>("/api/deliveries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),

  // Ticket 101: editar, apagar e Lixeira. DELETE e restaurar mandam JSON {} por causa do gancho do ADR 0005.
  updateDelivery: (id: number, input: DeliveryInput) =>
    request<Delivery>(`/api/deliveries/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  deleteDelivery: (id: number) =>
    request<null>(`/api/deliveries/${id}`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: "{}",
    }),
  trash: () => request<TrashItem[]>("/api/trash"),
  restore: (item: Pick<TrashItem, "kind" | "id">) =>
    request<RestoredOutcome | null>(`/api/trash/${encodeURIComponent(item.kind)}/${item.id}/restore`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }),
};

/** Item da Lixeira (GET /api/trash). */
/** term só vem no Objetivo e na Ação do PDI (o prazo, para a etiqueta). */
/** 702: restaurar um Resultado devolve as Entregas que receberam o texto. */
export type RestoredOutcome = { deliveries: { title: string; inTrash: boolean }[] };
export type TrashItem = { kind: string; id: number; title: string; deletedAt: string; term?: string };

// Tickets 102 e 302 · PDI. Progresso, atrasada e ordem já vêm prontos do core.
export type PdiTerm = "short" | "medium" | "long";
export type PdiStatus = "todo" | "doing" | "done";
export type PdiAction = {
  id: number;
  goalId: number;
  term: PdiTerm;
  title: string;
  dueDate: string | null;
  status: PdiStatus;
  overdue: boolean;
  /** Ticket 601b: Competência ligada (opcional). */
  competencyId: number | null;
  competencyName: string | null;
  createdAt: string;
  updatedAt: string;
};
/** done e total só vêm quando há Ações. */
type PdiCounts = { progress: number | null; done?: number; total?: number };
export type PdiGoal = { id: number; term: PdiTerm; text: string; createdAt: string; updatedAt: string };
export type PdiGoalView = PdiGoal & PdiCounts & { actions: PdiAction[] };
/** Prazo: as contas somam as Ações de todos os Objetivos. */
export type PdiBlock = { term: PdiTerm } & PdiCounts & { goals: PdiGoalView[] };
export type Pdi = { blocks: PdiBlock[] };
/** GET /api/dashboard · pdi. todo: até 6 não feitas, na ordem do core, com o texto do Objetivo. */
export type PdiSummary = {
  blocks: ({ term: PdiTerm } & PdiCounts)[];
  todo: (PdiAction & { goalText: string })[];
  pendingCount: number;
  actionCount: number;
};

/** Gravação em JSON; o DELETE leva {} porque o servidor exige content-type JSON (ADR 0005). */
const write = <T>(method: "POST" | "PUT" | "DELETE", path: string, body: unknown = {}) =>
  request<T>(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

// Ticket 201 · Tipos simples de registro (/api/<plural>, src/server/records.ts). 202 e 203 só acrescentam o tipo.
export type FeedbackContext = "one_on_one" | "appraisal" | "informal";
export type FeedbackType = "praise" | "improvement";
export type Feedback = {
  id: number;
  date: string;
  giver: string | null;
  context: FeedbackContext | null;
  said: string;
  type: FeedbackType;
  createdAt: string;
  updatedAt: string;
};

/** Item de qualquer tipo simples: id mais os campos da lista de campos. */
export type RecordItem = { id: number } & Record<string, unknown>;

export const recordsApi = (plural: string) => ({
  list: () => request<RecordItem[]>(`/api/${plural}`),
  create: (input: Record<string, unknown>) => write<RecordItem>("POST", `/api/${plural}`, input),
  update: (id: number, input: Record<string, unknown>) => write<RecordItem>("PUT", `/api/${plural}/${id}`, input),
  remove: (id: number) => write<null>("DELETE", `/api/${plural}/${id}`),
});

// Ticket 601a · Detalhe da Competência: evidências (Entrega, Curso, Feedback) e Ações do PDI ligadas.
export type CompetencyEvidence = { kind: "delivery" | "course" | "feedback"; id: number; title: string; date: string };
export type CompetencyDetail = RecordItem & {
  name: string;
  type: "technical" | "behavioral";
  currentLevel: number | null;
  targetLevel: number | null;
  evidences: CompetencyEvidence[];
  actions: { id: number; title: string; term: string; status: string; dueDate: string | null }[];
};
export const competencyApi = {
  get: (id: number) => request<CompetencyDetail>(`/api/competencies/${id}`),
};

// Ticket 801 · "Preparar 1:1" (GET /api/prepare, só leitura). Período, frase e contas vêm prontos do core.
export type PreparePeriod = "since-appraisal" | "last-3-months" | "appraisal" | "dates";
export type PrepareQuery = { period?: PreparePeriod; appraisalId?: number; from?: string; to?: string };
export type PrepareFeedback = {
  id: number;
  date: string;
  title: string | null;
  context: FeedbackContext | null;
  giver: string | null;
  said: string;
};
export type Prepare = {
  period: { kind: PreparePeriod; from: string; to: string; appraisalId: number | null; range: string; label: string };
  sinceAppraisalAvailable: boolean;
  appraisals: { id: number; cycle: string; from: string | null; to: string | null }[];
  deliveries: { id: number; date: string; title: string; result: string | null; resultMetric: string | null }[];
  praises: PrepareFeedback[];
  improvements: PrepareFeedback[];
  /** 802: Cursos concluídos e Ações do PDI feitas no período, da mais recente para a mais antiga. */
  courses: { id: number; name: string; institution: string | null; completedOn: string }[];
  actions: { id: number; title: string; goalText: string; term: PdiTerm; doneOn: string }[];
  counts: { deliveries: number; praises: number; improvements: number; courses: number; actions: number };
  /** 802: concluídos ou feitos sem data, que ficam de fora da lista (conta do core). */
  coursesWithoutDate: number;
  actionsWithoutDate: number;
};
export const prepareApi = {
  get: (query: PrepareQuery = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value !== undefined) params.set(key, String(value));
    const search = params.toString();
    return request<Prepare>(search ? `/api/prepare?${search}` : "/api/prepare");
  },
};

export const pdiApi = {
  get: () => request<Pdi>("/api/pdi"),
  createGoal: (input: { term: PdiTerm; text: string }) => write<PdiGoal>("POST", "/api/pdi/goals", input),
  updateGoal: (id: number, text: string) => write<PdiGoal>("PUT", `/api/pdi/goals/${id}`, { text }),
  removeGoal: (id: number) => write<null>("DELETE", `/api/pdi/goals/${id}`),
  createAction: (input: { goalId: number; title: string; dueDate: string; competencyId: number | null }) =>
    write<PdiAction>("POST", "/api/pdi/actions", input),
  updateAction: (
    id: number,
    patch: { goalId?: number; title?: string; dueDate?: string; status?: PdiStatus; competencyId?: number | null },
  ) => write<PdiAction>("PUT", `/api/pdi/actions/${id}`, patch),
  removeAction: (id: number) => write<null>("DELETE", `/api/pdi/actions/${id}`),
};
