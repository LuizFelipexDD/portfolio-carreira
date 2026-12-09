// Chamadas à API do próprio sistema (mesma origem). Tipos espelham as respostas de src/server.

export type Delivery = { id: number; date: string; title: string; createdAt: string; updatedAt: string };
/** pdi: contas de cada bloco e o checklist "O que fazer", prontos do core (ticket 103). */
export type Dashboard = { year: number; counters: { deliveries: number }; pdi: PdiSummary };
export type FieldErrors = Partial<Record<"title" | "date", string>>;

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
  dashboard: () => request<Dashboard>("/api/dashboard"),
  deliveries: () => request<Delivery[]>("/api/deliveries"),
  createDelivery: (input: { date: string; title: string }) =>
    request<Delivery>("/api/deliveries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),

  // Ticket 101: editar, apagar e Lixeira. DELETE e restaurar mandam JSON {} por causa do gancho do ADR 0005.
  updateDelivery: (id: number, input: { date: string; title: string }) =>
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
    request<null>(`/api/trash/${encodeURIComponent(item.kind)}/${item.id}/restore`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }),
};

/** Item da Lixeira (GET /api/trash). */
/** term só vem na Ação do PDI (o bloco, para a etiqueta). */
export type TrashItem = { kind: string; id: number; title: string; deletedAt: string; term?: string };

// Ticket 102 · PDI. Progresso, atrasada e ordem já vêm prontos do core.
export type PdiTerm = "short" | "medium" | "long";
export type PdiStatus = "todo" | "doing" | "done";
export type PdiAction = {
  id: number;
  term: PdiTerm;
  title: string;
  dueDate: string | null;
  status: PdiStatus;
  overdue: boolean;
  createdAt: string;
  updatedAt: string;
};
/** done e total só vêm quando o bloco tem Ações. */
export type PdiBlock = {
  term: PdiTerm;
  goal: string | null;
  progress: number | null;
  done?: number;
  total?: number;
  actions: PdiAction[];
};
export type Pdi = { blocks: PdiBlock[] };
/** GET /api/dashboard · pdi. todo: até 6 não feitas, na ordem do core. */
export type PdiSummary = {
  blocks: Pick<PdiBlock, "term" | "progress" | "done" | "total">[];
  todo: PdiAction[];
  pendingCount: number;
  actionCount: number;
};

/** Gravação em JSON; o DELETE leva {} porque o servidor exige content-type JSON (ADR 0005). */
const write = <T>(method: "POST" | "PUT" | "DELETE", path: string, body: unknown = {}) =>
  request<T>(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const pdiApi = {
  get: () => request<Pdi>("/api/pdi"),
  setGoal: (term: PdiTerm, goal: string) =>
    write<{ term: PdiTerm; goal: string | null }>("PUT", `/api/pdi/goals/${term}`, { goal }),
  createAction: (input: { term: PdiTerm; title: string; dueDate: string }) =>
    write<PdiAction>("POST", "/api/pdi/actions", input),
  updateAction: (id: number, patch: { title?: string; dueDate?: string; status?: PdiStatus }) =>
    write<PdiAction>("PUT", `/api/pdi/actions/${id}`, patch),
  removeAction: (id: number) => write<null>("DELETE", `/api/pdi/actions/${id}`),
};
