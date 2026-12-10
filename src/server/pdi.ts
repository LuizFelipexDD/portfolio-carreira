// Rotas do PDI (tickets 102 e 302). As contas ficam no core; aqui só HTTP.
import type { FastifyInstance } from "fastify";
import type { Portfolio } from "../core/index.ts";

const ACTION_NOT_FOUND = { code: "not_found", message: "Esta Ação do PDI não existe ou foi apagada." } as const;
const GOAL_NOT_FOUND = { code: "not_found", message: "Este Objetivo do PDI não existe ou está na Lixeira." } as const;

/** Só inteiros positivos com até 15 dígitos; o resto vira 404. */
const parseId = (raw: string): number | null => (/^\d{1,15}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null);

type IdParams = { Params: { id: string } };

/** O "hoje" da Ação atrasada vem do fuso com que o Portfolio foi aberto (timeZone do buildApp). */
export function registerPdiRoutes(app: FastifyInstance, portfolio: Portfolio) {
  app.get("/api/pdi", async () => portfolio.pdi.get());

  app.post("/api/pdi/goals", async (request, reply) => {
    const goal = portfolio.pdi.goals.create(request.body);
    return reply.code(201).send(goal);
  });

  // Só o texto muda; o term que vier é ignorado. A rota antiga /api/pdi/goals/:term cai aqui e dá 404.
  app.put<IdParams>("/api/pdi/goals/:id", async (request, reply) => {
    const id = parseId(request.params.id);
    if (id === null) return reply.code(404).send(GOAL_NOT_FOUND);
    const goal = portfolio.pdi.goals.update(id, request.body);
    return goal ?? reply.code(404).send(GOAL_NOT_FOUND);
  });

  app.delete<IdParams>("/api/pdi/goals/:id", async (request, reply) => {
    const id = parseId(request.params.id);
    if (id === null || !portfolio.pdi.goals.remove(id)) return reply.code(404).send(GOAL_NOT_FOUND);
    return reply.code(204).send();
  });

  app.post("/api/pdi/actions", async (request, reply) => {
    const action = portfolio.pdi.actions.create(request.body);
    return reply.code(201).send(action);
  });

  app.put<IdParams>("/api/pdi/actions/:id", async (request, reply) => {
    const id = parseId(request.params.id);
    const action = id === null ? null : portfolio.pdi.actions.update(id, request.body);
    if (!action) return reply.code(404).send(ACTION_NOT_FOUND);
    return action;
  });

  app.delete<IdParams>("/api/pdi/actions/:id", async (request, reply) => {
    const id = parseId(request.params.id);
    if (id === null || !portfolio.pdi.actions.remove(id)) return reply.code(404).send(ACTION_NOT_FOUND);
    return reply.code(204).send();
  });
}
