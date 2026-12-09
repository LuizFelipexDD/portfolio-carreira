// Chamadas à API do próprio sistema (mesma origem). Tipos espelham as respostas de src/server.

export type Delivery = { id: number; date: string; title: string; createdAt: string; updatedAt: string };
export type Dashboard = { year: number; counters: { deliveries: number } };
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
export type TrashItem = { kind: string; id: number; title: string; deletedAt: string };
