// Rotas do PDI (ticket 102). As contas ficam no core; aqui só HTTP.
import type { FastifyInstance } from "fastify";
import type { Portfolio } from "../core/index.ts";

const NOT_FOUND = { code: "not_found", message: "Esta Ação do PDI não existe ou foi apagada." } as const;

/** Só inteiros positivos com até 15 dígitos; o resto vira 404. */
const parseId = (raw: string): number | null => (/^\d{1,15}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null);

/** O "hoje" da Ação atrasada vem do fuso com que o Portfolio foi aberto (timeZone do buildApp). */
export function registerPdiRoutes(app: FastifyInstance, portfolio: Portfolio) {
  app.get("/api/pdi", async () => portfolio.pdi.get());

  app.put<{ Params: { term: string }; Body: { goal?: unknown } }>("/api/pdi/goals/:term", async (request) =>
    portfolio.pdi.setGoal(request.params.term, request.body?.goal ?? null),
  );

  app.post("/api/pdi/actions", async (request, reply) => {
    const action = portfolio.pdi.actions.create(request.body);
    return reply.code(201).send(action);
  });

  app.put<{ Params: { id: string } }>("/api/pdi/actions/:id", async (request, reply) => {
    const id = parseId(request.params.id);
    const action = id === null ? null : portfolio.pdi.actions.update(id, request.body);
    if (!action) return reply.code(404).send(NOT_FOUND);
    return action;
  });

  app.delete<{ Params: { id: string } }>("/api/pdi/actions/:id", async (request, reply) => {
    const id = parseId(request.params.id);
    if (id === null || !portfolio.pdi.actions.remove(id)) return reply.code(404).send(NOT_FOUND);
    return reply.code(204).send();
  });
}
