// Rotas genéricas dos tipos simples (ticket 201, R3): /api/<plural> com GET, POST, PUT /:id e DELETE /:id.
// Ficam atrás do mesmo gancho de Host, Origin e JSON do ADR 0005 (registrado em app.ts), sem afrouxá-lo.
// Restaurar segue em /api/trash/:kind/:id/restore (trash.ts). As regras moram no core; aqui só HTTP.
import type { FastifyInstance } from "fastify";

/** O que o core devolve para cada tipo (src/core/records.ts). */
type RecordApi = {
  list(): unknown[];
  create(input: unknown): unknown;
  update(id: number, input: unknown): unknown | null;
  remove(id: number): boolean;
  /** Opcional: detalhe de um item (GET /:id), null se não existe ou está na Lixeira. */
  get?(id: number): unknown | null;
};

const PLURAL = /^[a-z][a-z-]*$/;

/** Id da URL: só inteiro positivo com até 15 dígitos; o resto é item inexistente. */
const parseId = (raw: string): number | null => (/^\d{1,15}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null);

type IdParams = { Params: { id: string } };

/** notFound: texto do 404, ex.: "Este Feedback não existe ou está na Lixeira." */
export function registerRecordRoutes(app: FastifyInstance, plural: string, records: RecordApi, notFound: string) {
  if (!PLURAL.test(plural)) throw new Error(`Rota inválida: ${plural}`);
  const base = `/api/${plural}`;
  const missing = { code: "not_found", message: notFound } as const;

  app.get(base, async () => records.list());

  const { get } = records;
  if (get) {
    app.get<IdParams>(`${base}/:id`, async (request, reply) => {
      const id = parseId(request.params.id);
      const found = id === null ? null : get.call(records, id);
      return found ?? reply.code(404).send(missing);
    });
  }

  app.post(base, async (request, reply) => reply.code(201).send(records.create(request.body)));

  app.put<IdParams>(`${base}/:id`, async (request, reply) => {
    const id = parseId(request.params.id);
    const updated = id === null ? null : records.update(id, request.body);
    return updated ?? reply.code(404).send(missing);
  });

  app.delete<IdParams>(`${base}/:id`, async (request, reply) => {
    const id = parseId(request.params.id);
    if (id === null || !records.remove(id)) return reply.code(404).send(missing);
    return reply.code(204).send();
  });
}
