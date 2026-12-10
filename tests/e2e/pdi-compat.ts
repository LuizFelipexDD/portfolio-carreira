// 302 · Ponte para os testes de tela antigos do PDI (102, 103, 202, 203 e 301): desde o 302 cada prazo tem vários
// Objetivos e cada Ação nasce num deles. Estes helpers deixam os testes antigos com as mesmas verificações.
import { type APIRequestContext, expect, type Locator, type Page } from "@playwright/test";

// 401 · Na tela PDI a Ação começa recolhida (só título e seta) e Editar/Excluir ficam no menu de 3 pontinhos.
// Estes helpers abrem o cartão e o menu; as verificações dos testes antigos continuam as mesmas.
type Scope = Page | Locator;

const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Botão que abre/recolhe a Ação (título + seta). Recolhida e atrasada, o nome ganha ", Atrasada". */
export const actionToggle = (s: Scope, title: string) =>
  s
    .getByRole("button", { name: new RegExp(`^${escapeRe(title)}(\\s*, Atrasada)?$`) })
    .and(s.locator("[aria-expanded]"));

/** Abre o cartão da Ação, se estiver recolhido. */
export async function expandAction(s: Scope, title: string) {
  const toggle = actionToggle(s, title);
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
}

export const actionMenu = (s: Scope, title: string) =>
  s.getByRole("button", { name: `Opções da Ação ${title}`, exact: true });
export const goalMenu = (s: Scope, text: string) =>
  s.getByRole("button", { name: `Opções do Objetivo ${text}`, exact: true });

/** Clica nos 3 pontinhos e escolhe o item ("Editar" ou "Excluir"). */
export async function choose(trigger: Locator, item: "Editar" | "Excluir") {
  await trigger.click();
  await trigger.page().getByRole("menuitem", { name: item, exact: true }).click();
}

/** Mesmo caminho só com o teclado: foco nos pontinhos, Enter abre (foco em Editar), seta para baixo vai a Excluir. */
export async function chooseByKeyboard(trigger: Locator, item: "Editar" | "Excluir") {
  await trigger.focus();
  await trigger.press("Enter");
  const page = trigger.page();
  await expect(page.getByRole("menuitem", { name: "Editar", exact: true })).toBeFocused();
  if (item === "Excluir") await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: item, exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
}

/** Abre a Ação e escolhe Editar ou Excluir no menu dela. */
export async function actionChoose(s: Scope, title: string, item: "Editar" | "Excluir") {
  await expandAction(s, title);
  await choose(actionMenu(s, title), item);
}

// 402 · O formulário da Ação não tem mais o campo "Objetivo" e o botão "+ Nova Ação do PDI" do prazo saiu:
// a Ação nasce pelo "+ Ação neste Objetivo" de dentro do Objetivo.
/** "+ Ação neste Objetivo" de um Objetivo pelo texto; sem texto, o do 1º Objetivo do escopo. */
export const addActionIn = (s: Scope, goalText?: string) =>
  goalText === undefined
    ? s.getByRole("button", { name: /^\+ Ação no Objetivo / }).first()
    : s.getByRole("button", { name: `+ Ação no Objetivo ${goalText}`, exact: true });

/** "+ Ação neste Objetivo" do Objetivo pelo id (o que ensureGoal devolve). */
export const addActionInGoal = (s: Scope, goalId: number) => s.locator(`[data-nag="${goalId}"]`);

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
