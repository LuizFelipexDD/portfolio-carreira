// Rotas do ticket 101: editar e apagar Entrega, Lixeira e restaurar.
// Passam pelo mesmo gancho de Host, Origin e JSON do ADR 0005 (registrado em app.ts).
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Portfolio } from "../core/index.ts";

const DELIVERY_NOT_FOUND = "Esta Entrega não existe ou está na Lixeira.";
const NOT_IN_TRASH = "Este item não está na Lixeira.";

/** Id da URL: só inteiro positivo. Qualquer outra coisa é tratada como item inexistente. */
function parseId(value: string): number | null {
  if (!/^\d{1,15}$/.test(value)) return null;
  const id = Number(value);
  return id > 0 ? id : null;
}

const notFound = (reply: FastifyReply, message: string) => reply.code(404).send({ code: "not_found", message });

type IdParams = { Params: { id: string } };
type TrashParams = { Params: { kind: string; id: string } };

export function registerTrashRoutes(app: FastifyInstance, portfolio: Portfolio) {
  app.put<IdParams>("/api/deliveries/:id", async (request, reply) => {
    const id = parseId(request.params.id);
    const updated = id === null ? null : portfolio.deliveries.update(id, request.body);
    return updated ?? notFound(reply, DELIVERY_NOT_FOUND);
  });

  app.delete<IdParams>("/api/deliveries/:id", async (request, reply) => {
    const id = parseId(request.params.id);
    if (id === null || !portfolio.deliveries.remove(id)) return notFound(reply, DELIVERY_NOT_FOUND);
    return reply.code(204).send();
  });

  app.get("/api/trash", async () => portfolio.trash.list());

  app.post<TrashParams>("/api/trash/:kind/:id/restore", async (request, reply) => {
    const id = parseId(request.params.id);
    // 702: o Resultado volta dentro da Entrega; a resposta diz qual, para a tela avisar.
    if (request.params.kind === "outcome") {
      const merged = id === null ? null : portfolio.trash.restoreOutcome(id);
      if (!merged) return notFound(reply, NOT_IN_TRASH);
      return reply.code(200).send({ deliveries: merged.deliveries });
    }
    if (id === null || !portfolio.trash.restore(request.params.kind, id)) return notFound(reply, NOT_IN_TRASH);
    return reply.code(204).send();
  });
}
