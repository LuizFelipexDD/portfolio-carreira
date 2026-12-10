// 302 · Ponte para os testes antigos do PDI (102, 103 e Lixeira): desde o 302 cada prazo tem vários Objetivos e
// cada Ação nasce num deles. Estes helpers deixam os testes antigos com as mesmas verificações:
// - withGoal troca o term da Ação pelo goalId de um Objetivo daquele prazo (cria um quando ainda não há);
// - flatBlock devolve o bloco com goal (texto do 1º Objetivo) e actions (as Ações de todos os Objetivos).
type Inject = (opts: {
  method: "GET" | "POST";
  url: string;
  headers: Record<string, string>;
  payload?: string;
}) => Promise<{ statusCode: number; json: () => unknown }>;

type Action = { id: number; dueDate: string | null };
type Block = { term: string; goals: { id: number; text: string; actions: Action[] }[] };

const byDue = (a: Action, b: Action) =>
  a.dueDate === b.dueDate
    ? a.id - b.id
    : a.dueDate === null
      ? 1
      : b.dueDate === null
        ? -1
        : a.dueDate.localeCompare(b.dueDate);

export function flatBlock<T extends Block>(b: T) {
  const { goals, ...rest } = b;
  return { ...rest, goal: goals[0]?.text ?? null, actions: goals.flatMap((g) => g.actions).sort(byDue) };
}

export async function withGoal(
  inject: Inject,
  headers: Record<string, string>,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const { term, ...rest } = body;
  if (typeof term !== "string" || !["short", "medium", "long"].includes(term)) return body;
  const pdi = (await inject({ method: "GET", url: "/api/pdi", headers })).json() as { blocks: Block[] };
  let goalId = pdi.blocks.find((b) => b.term === term)?.goals[0]?.id;
  if (goalId === undefined) {
    const res = await inject({
      method: "POST",
      url: "/api/pdi/goals",
      headers: { ...headers, "content-type": "application/json" },
      payload: JSON.stringify({ term, text: `Objetivo de teste (${term})` }),
    });
    goalId = (res.json() as { id: number }).id;
  }
  return { ...rest, goalId };
}
