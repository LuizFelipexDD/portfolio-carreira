// 302 · Ponte para os testes de tela antigos do PDI (102, 103, 202, 203 e 301): desde o 302 cada prazo tem vários
// Objetivos e cada Ação nasce num deles. Estes helpers deixam os testes antigos com as mesmas verificações.
import { type APIRequestContext, expect } from "@playwright/test";

type Term = "short" | "medium" | "long";
type Action = { id: number; title: string; status: string; dueDate: string | null };
type Block = { term: Term; goals: { id: number; text: string; actions: Action[] }[] };

async function blocks(request: APIRequestContext): Promise<Block[]> {
  const res = await request.get("/api/pdi");
  expect(res.status()).toBe(200);
  return ((await res.json()) as { blocks: Block[] }).blocks;
}

/** Id do 1º Objetivo do prazo; cria "Objetivo de teste (prazo)" quando ainda não há. */
export async function ensureGoal(request: APIRequestContext, origin: string, term: Term | string): Promise<number> {
  const found = (await blocks(request)).find((b) => b.term === term)?.goals[0]?.id;
  if (found !== undefined) return found;
  const res = await request.post("/api/pdi/goals", {
    data: { term, text: `Objetivo de teste (${term})` },
    headers: { origin },
  });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { id: number }).id;
}

/** Cria a Ação pelo prazo, como no 102: o term vira o goalId de um Objetivo daquele prazo. */
export async function postAction(
  request: APIRequestContext,
  origin: string,
  body: { term: Term | string; title: string; dueDate?: string | null },
) {
  const { term, ...rest } = body;
  return request.post("/api/pdi/actions", {
    data: { ...rest, goalId: await ensureGoal(request, origin, term) },
    headers: { origin },
  });
}

/** Todas as Ações do PDI, de todos os Objetivos. */
export async function allActions(request: APIRequestContext): Promise<Action[]> {
  return (await blocks(request)).flatMap((b) => b.goals.flatMap((g) => g.actions));
}

/** Zera o PDI: apaga cada Objetivo (as Ações vão junto para a Lixeira). */
export async function resetPdi(request: APIRequestContext, origin: string) {
  for (const b of await blocks(request))
    for (const g of b.goals)
      expect((await request.delete(`/api/pdi/goals/${g.id}`, { data: {}, headers: { origin } })).ok()).toBe(true);
}
