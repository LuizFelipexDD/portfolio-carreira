// Ticket 302 · Testes de aceitação na costura da Tela (Playwright + Edge contra `npm run dev`, E2E_PORT da delegação).
// Critérios 2 a 7, 9 e 10 e os cuidados de tela. Os critérios 1 e 8 (banco antigo) ficam na costura HTTP
// (src/server/migration-0006.acceptance.test.ts), porque o servidor de tela parte sempre de um banco novo.
// Nomes visíveis vêm do protótipo do M3 (docs/specs/tests/302.md); sem classes CSS. Cada teste zera o PDI pela API.
import { type APIRequestContext, expect, type Locator, type Page, test } from "@playwright/test";
import { actionChoose, choose, expandAction, goalMenu } from "./pdi-compat.ts";

const BLOCKS = {
  short: "Curto prazo · até 6 meses",
  medium: "Médio prazo · 6 a 18 meses",
  long: "Longo prazo · mais de 18 meses",
} as const;
type Term = keyof typeof BLOCKS;
type Goal = { id: number; text: string; actions: { id: number }[] };

const unique = (label: string) => `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const region = (page: Page, term: Term) => page.getByRole("region", { name: BLOCKS[term], exact: true });
const goalCard = (page: Page, text: string): Locator =>
  page.getByRole("article", { name: `Objetivo: ${text}`, exact: true });
const goalBar = (page: Page, text: string) =>
  page.getByRole("progressbar", { name: `Progresso do Objetivo ${text}`, exact: true });
const termBar = (page: Page, term: Term) =>
  region(page, term).getByRole("progressbar", {
    name: `Progresso do ${({ short: "curto", medium: "médio", long: "longo" } as const)[term]} prazo`,
    exact: true,
  });

let origin = "";
const h = () => ({ origin });

async function resetPdi(request: APIRequestContext) {
  const res = await request.get("/api/pdi");
  expect(res.status()).toBe(200);
  const { blocks } = (await res.json()) as { blocks: { goals?: Goal[] }[] };
  for (const b of blocks)
    for (const g of b.goals ?? [])
      expect((await request.delete(`/api/pdi/goals/${g.id}`, { data: {}, headers: h() })).ok()).toBe(true);
}
async function apiGoal(request: APIRequestContext, term: Term, text: string) {
  const res = await request.post("/api/pdi/goals", { data: { term, text }, headers: h() });
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: number };
}
async function apiAction(request: APIRequestContext, goalId: number, title: string, status?: "done") {
  const res = await request.post("/api/pdi/actions", { data: { goalId, title, dueDate: "2030-01-15" }, headers: h() });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: number };
  if (status) expect((await request.put(`/api/pdi/actions/${id}`, { data: { status }, headers: h() })).ok()).toBe(true);
  return id;
}

async function openPdi(page: Page) {
  await page.goto("/#pdi");
  await expect(page.getByRole("heading", { level: 1, name: "Seu PDI", exact: true })).toBeVisible();
}

test.beforeEach(async ({ request, baseURL }) => {
  origin = baseURL ?? "";
  await resetPdi(request);
});

test.describe("302 · Tela PDI com vários Objetivos", () => {
  test("Critério 2 · Criar um segundo Objetivo no Curto prazo: aparece na lista e continua depois de recarregar", async ({
    page,
    request,
  }) => {
    const first = unique("Primeiro");
    const second = unique("Segundo");
    await apiGoal(request, "short", first);
    await openPdi(page);
    await region(page, "short").getByRole("button", { name: "+ Novo Objetivo", exact: true }).click();
    await page.getByLabel("Objetivo", { exact: true }).fill(second);
    await page.getByRole("button", { name: "Adicionar Objetivo", exact: true }).click();
    await expect(region(page, "short").getByRole("article")).toHaveCount(2);
    await expect(region(page, "short").getByRole("article").nth(1)).toHaveAccessibleName(`Objetivo: ${second}`);
    await page.reload();
    await expect(goalCard(page, first)).toBeVisible();
    await expect(goalCard(page, second)).toBeVisible();
  });

  test("Critério 3 · Sem Objetivo o botão de Ação fica desativado e explica; com Objetivo a Ação nasce debaixo dele, com o nome", async ({
    page,
    request,
  }) => {
    await openPdi(page);
    const add = region(page, "medium").getByRole("button", { name: "+ Nova Ação do PDI", exact: true });
    await expect(add).toBeDisabled();
    await expect(add).toHaveAccessibleDescription("Crie um Objetivo antes: toda Ação fica debaixo de um Objetivo.");

    const g1 = unique("Chegar a Pleno");
    const g2 = unique("Mentorar");
    await apiGoal(request, "medium", g1);
    await apiGoal(request, "medium", g2);
    await apiGoal(request, "short", unique("De outro prazo"));
    await page.reload();
    await region(page, "medium").getByRole("button", { name: "+ Nova Ação do PDI", exact: true }).click();
    const title = unique("Liderar um projeto");
    await page.getByLabel("Ação", { exact: true }).fill(title);
    const select = page.getByLabel("Objetivo", { exact: true });
    await expect(select.getByRole("option")).toHaveText([g1, g2]);
    await select.selectOption({ label: g2 });
    await page.getByLabel("Prazo", { exact: true }).fill("2030-03-01");
    await page.getByRole("button", { name: "Adicionar Ação", exact: true }).click();
    const card = goalCard(page, g2);
    await expect(card.getByText(title, { exact: true })).toBeVisible();
    // 401: a etiqueta "Objetivo: nome" saiu da tela PDI (continua no Painel, Critério 7).
    await expect(card.getByText(`Objetivo: ${g2}`, { exact: true })).toHaveCount(0);
    await expect(goalCard(page, g1).getByText(title, { exact: true })).toHaveCount(0);
  });

  test("Critério 4 · Marcar Feita sobe a barra do Objetivo e a do prazo, que soma os Objetivos", async ({
    page,
    request,
  }) => {
    const g1 = unique("Comunicação");
    const g2 = unique("Arquitetura");
    const id1 = (await apiGoal(request, "short", g1)).id;
    const id2 = (await apiGoal(request, "short", g2)).id;
    const t1 = unique("Ler");
    await apiAction(request, id1, t1);
    await apiAction(request, id1, unique("Apresentar"));
    await apiAction(request, id2, unique("Curso"), "done");
    await apiAction(request, id2, unique("Sistema"));
    await openPdi(page);
    await expect(termBar(page, "short")).toHaveAttribute("aria-valuenow", "25");
    await expect(goalBar(page, g1)).toHaveAttribute("aria-valuenow", "0");

    await expandAction(page, t1); // 401: a Ação começa recolhida
    await page
      .getByRole("group", { name: `Situação de ${t1}`, exact: true })
      .getByRole("button", { name: "Feita", exact: true })
      .click();
    await expect(goalBar(page, g1)).toHaveAttribute("aria-valuenow", "50");
    await expect(goalBar(page, g2)).toHaveAttribute("aria-valuenow", "50");
    await expect(termBar(page, "short")).toHaveAttribute("aria-valuenow", "50");
  });

  test("Critério 5 · Editar o Objetivo mostra o valor novo; vazio ou 501 caracteres: aviso em português e nada é salvo", async ({
    page,
    request,
  }) => {
    const text = unique("Original");
    await apiGoal(request, "long", text);
    await openPdi(page);
    const edit = goalMenu(page, text); // 401: Editar no menu de 3 pontinhos; o foco volta a ele

    for (const [value, message] of [
      ["   ", "Escreva o Objetivo."],
      ["x".repeat(501), "O Objetivo pode ter até 500 caracteres."],
    ] as const) {
      await choose(edit, "Editar");
      const field = page.getByLabel("Objetivo", { exact: true });
      await field.fill(value);
      await page.getByRole("button", { name: "Salvar Objetivo", exact: true }).click();
      await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
      await expect(field).toBeFocused();
      await page.getByRole("button", { name: "Cancelar", exact: true }).click();
      await expect(edit).toBeFocused();
    }
    await page.reload();
    await expect(goalCard(page, text)).toBeVisible();

    const renamed = unique("Renomeado");
    await choose(edit, "Editar");
    await page.getByLabel("Objetivo", { exact: true }).fill(renamed);
    await page.getByRole("button", { name: "Salvar Objetivo", exact: true }).click();
    await expect(goalCard(page, renamed)).toBeVisible();
    await expect(goalCard(page, text)).toHaveCount(0);
  });

  test("Critério 6 · Apagar Objetivo: confirmação diz '2 Ações', foco preso e volta; ao confirmar some, vai à Lixeira e restaura tudo", async ({
    page,
    request,
  }) => {
    const text = unique("Vai e volta");
    const keep = unique("Fica");
    const id = (await apiGoal(request, "short", text)).id;
    const keepId = (await apiGoal(request, "short", keep)).id;
    const a1 = unique("Ação um");
    const a2 = unique("Ação dois");
    await apiAction(request, id, a1, "done");
    await apiAction(request, id, a2);
    await apiAction(request, keepId, unique("Outra"));
    await openPdi(page);
    await expect(termBar(page, "short")).toHaveAttribute("aria-valuenow", "33");

    const del = goalMenu(page, text); // 401: Excluir no menu; o foco volta aos 3 pontinhos
    await choose(del, "Excluir");
    const dialog = page.getByRole("alertdialog", { name: "Apagar o Objetivo?", exact: true });
    await expect(dialog).toContainText(text);
    await expect(dialog).toContainText(/\b2 Ações\b/);
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(del).toBeFocused();

    await choose(del, "Excluir");
    await dialog.getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(goalCard(page, text)).toHaveCount(0);
    await expect(page.getByText(a1, { exact: true })).toHaveCount(0);
    await expect(termBar(page, "short")).toHaveAttribute("aria-valuenow", "0");

    await page.goto("/#lixeira");
    const row = page.getByRole("listitem").filter({ has: page.getByText(text, { exact: true }) });
    await expect(row.getByText("Objetivo do PDI · Curto prazo", { exact: true })).toBeVisible();
    await expect(page.getByText(a1, { exact: true })).toHaveCount(0); // as levadas junto não ficam soltas
    await page.getByRole("button", { name: `Restaurar ${text}`, exact: true }).click();

    await openPdi(page);
    await expect(goalCard(page, text).getByText(a1, { exact: true })).toBeVisible();
    await expect(goalCard(page, text).getByText(a2, { exact: true })).toBeVisible();
    await expect(termBar(page, "short")).toHaveAttribute("aria-valuenow", "33");
  });

  test("Critério 7 · No Painel o checklist mostra o Objetivo de cada Ação e a barra bate com a da tela PDI", async ({
    page,
    request,
  }) => {
    const g = unique("Comunicação");
    const id = (await apiGoal(request, "short", g)).id;
    const pending = unique("Ler o livro");
    await apiAction(request, id, pending);
    await apiAction(request, id, unique("Feita"), "done");
    await apiAction(request, (await apiGoal(request, "short", unique("Outro"))).id, unique("Mais uma"));

    await openPdi(page);
    const pdiValue = await termBar(page, "short").getAttribute("aria-valuenow");
    await page.goto("/");
    const item = page
      .getByRole("region", { name: "O que fazer", exact: true })
      .getByRole("listitem")
      .filter({ hasText: pending });
    await expect(item).toContainText(`Objetivo: ${g}`);
    await expect(page.getByRole("group", { name: /Progresso do PDI/ }).getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      pdiValue ?? "x",
    );
  });

  test("Critério 9 · Editar a Ação e trocar o Objetivo (só os do mesmo prazo) a move e ajusta as duas barras", async ({
    page,
    request,
  }) => {
    const from = unique("De");
    const to = unique("Para");
    const fromId = (await apiGoal(request, "short", from)).id;
    await apiGoal(request, "short", to);
    await apiGoal(request, "long", unique("Longe"));
    const title = unique("Mover-me");
    await apiAction(request, fromId, title, "done");
    await openPdi(page);
    await expect(goalBar(page, from)).toHaveAttribute("aria-valuenow", "100");

    await actionChoose(page, title, "Editar");
    const select = page.getByLabel("Objetivo", { exact: true });
    await expect(select.getByRole("option")).toHaveText([from, to]);
    await select.selectOption({ label: to });
    await page.getByRole("button", { name: "Salvar Ação", exact: true }).click();
    await expect(goalCard(page, to).getByText(title, { exact: true })).toBeVisible();
    await expect(goalCard(page, from).getByText(title, { exact: true })).toHaveCount(0);
    await expect(goalBar(page, to)).toHaveAttribute("aria-valuenow", "100");
    await expect(goalBar(page, from)).toHaveCount(0);
  });

  test("Critério 10 · Em 390 px os Objetivos e as Ações ficam um embaixo do outro, sem rolagem lateral", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const ids: number[] = [];
    for (const n of [1, 2])
      ids.push((await apiGoal(request, "short", unique(`Objetivo longo ${n} ${"palavra ".repeat(12)}`))).id);
    for (const id of ids) await apiAction(request, id, unique(`Ação ${"comprida ".repeat(10)}`));
    await apiGoal(request, "medium", unique("Médio"));
    await openPdi(page);
    const cards = page.getByRole("article");
    await expect(cards).toHaveCount(3);
    const boxes = await Promise.all([0, 1, 2].map((i) => cards.nth(i).boundingBox()));
    for (let i = 1; i < boxes.length; i++)
      expect(boxes[i]?.y ?? 0).toBeGreaterThan((boxes[i - 1]?.y ?? 0) + (boxes[i - 1]?.height ?? 0) - 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("Cuidado de tela · Se a API falha ao criar o Objetivo, o formulário fica com o texto e o foco, e a lista não muda", async ({
    page,
    request,
  }) => {
    const existing = unique("Já existe");
    await apiGoal(request, "short", existing);
    await openPdi(page);
    await page.route("**/api/pdi/goals", (route) => route.abort());
    await region(page, "short").getByRole("button", { name: "+ Novo Objetivo", exact: true }).click();
    const field = page.getByLabel("Objetivo", { exact: true });
    const text = unique("Não salvo");
    await field.fill(text);
    await page.getByRole("button", { name: "Adicionar Objetivo", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: /[ãçéíóú]/ })).toBeVisible();
    await expect(field).toHaveValue(text);
    const focusKept = await page.evaluate(() => {
      const el = document.activeElement;
      return el?.tagName === "TEXTAREA" || el?.textContent?.trim() === "Adicionar Objetivo";
    });
    expect(focusKept).toBe(true);
    await expect(region(page, "short").getByRole("article")).toHaveCount(1);
    await expect(goalCard(page, existing)).toBeVisible();
  });
});
