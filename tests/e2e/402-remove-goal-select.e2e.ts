// Ticket 402 · O formulário da Ação não tem mais o campo "Objetivo": a Ação nasce pelo "+ Ação neste Objetivo"
// e fica no mesmo Objetivo ao editar. O botão "+ Nova Ação do PDI" do fim do prazo saiu. Cada teste zera o PDI.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { actionChoose, actionMenu, chooseByKeyboard, expandAction, resetPdi } from "./pdi-compat.ts";

const SHORT = "Curto prazo · até 6 meses";
const unique = (label: string) => `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

let origin = "";

async function apiGoal(request: APIRequestContext, text: string) {
  const res = await request.post("/api/pdi/goals", { data: { term: "short", text }, headers: { origin } });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { id: number }).id;
}
async function apiAction(request: APIRequestContext, goalId: number, title: string) {
  const res = await request.post("/api/pdi/actions", {
    data: { goalId, title, dueDate: "2030-01-15" },
    headers: { origin },
  });
  expect(res.status()).toBe(201);
}
const goalCard = (page: Page, text: string) => page.getByRole("article", { name: `Objetivo: ${text}`, exact: true });
const addIn = (page: Page, text: string) =>
  page.getByRole("button", { name: `+ Ação no Objetivo ${text}`, exact: true });
const form = (page: Page) => page.locator("form").filter({ has: page.getByLabel("Ação", { exact: true }) });

async function openPdi(page: Page) {
  await page.goto("/#pdi");
  await expect(page.getByRole("heading", { level: 1, name: "Seu PDI", exact: true })).toBeVisible();
}

test.beforeEach(async ({ request, baseURL }) => {
  origin = baseURL ?? "";
  await resetPdi(request, origin);
});

test.describe("402 · Formulário da Ação sem o campo Objetivo", () => {
  test("Critério 1 · + Ação neste Objetivo abre só Ação e Prazo, e a Ação salva fica naquele Objetivo", async ({
    page,
    request,
  }) => {
    const g1 = unique("Primeiro");
    const g2 = unique("Segundo");
    await apiGoal(request, g1);
    await apiGoal(request, g2);
    await openPdi(page);

    await addIn(page, g2).click();
    await expect(page.getByLabel("Objetivo", { exact: true })).toHaveCount(0);
    // Ação, Prazo e, desde o 601b, a Competência (opcional). Objetivo continua fora.
    await expect(form(page).locator("input, select, textarea")).toHaveCount(3);
    await expect(form(page).getByLabel("Competência (opcional)", { exact: true })).toBeVisible();
    await expect(form(page).getByLabel("Ação", { exact: true })).toBeVisible();
    await expect(form(page).getByLabel("Prazo", { exact: true })).toBeVisible();

    const title = unique("Nasce no segundo");
    await page.getByLabel("Ação", { exact: true }).fill(title);
    await page.getByLabel("Prazo", { exact: true }).fill("2030-03-01");
    await page.getByRole("button", { name: "Adicionar Ação", exact: true }).click();
    await expect(goalCard(page, g2).getByText(title, { exact: true })).toBeVisible();
    await expect(goalCard(page, g1).getByText(title, { exact: true })).toHaveCount(0);
    await page.reload();
    await expect(goalCard(page, g2).getByText(title, { exact: true })).toBeVisible();
  });

  test("Critério 2 · Editar a Ação não mostra o campo Objetivo e salvar a mantém no mesmo Objetivo", async ({
    page,
    request,
  }) => {
    const g1 = unique("Fica");
    const g2 = unique("Outro");
    const title = unique("Editar-me");
    await apiAction(request, await apiGoal(request, g1), title);
    await apiGoal(request, g2);
    await openPdi(page);

    await actionChoose(page, title, "Editar");
    await expect(page.getByLabel("Objetivo", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Trocar o Objetivo move a Ação para ele.")).toHaveCount(0);
    const renamed = unique("Editada");
    await page.getByLabel("Ação", { exact: true }).fill(renamed);
    await page.getByRole("button", { name: "Salvar Ação", exact: true }).click();
    await expect(goalCard(page, g1).getByText(renamed, { exact: true })).toBeVisible();
    await expect(goalCard(page, g2).getByText(renamed, { exact: true })).toHaveCount(0);
  });

  test("Critério 3 · Sem o botão + Nova Ação do PDI nem a frase 'Crie um Objetivo antes', com e sem Objetivo", async ({
    page,
    request,
  }) => {
    await openPdi(page);
    await expect(page.getByRole("button", { name: "+ Nova Ação do PDI", exact: true })).toHaveCount(0);
    await expect(page.getByText(/Crie um Objetivo antes/)).toHaveCount(0);

    await apiGoal(request, unique("Com Objetivo"));
    await page.reload();
    await expect(page.getByRole("region", { name: SHORT, exact: true }).getByRole("article")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "+ Nova Ação do PDI", exact: true })).toHaveCount(0);
  });

  test("Critério 4 · Excluir a Ação leva o foco ao + Ação neste Objetivo dela; Cancelar volta ao botão que abriu", async ({
    page,
    request,
  }) => {
    const g1 = unique("Dono");
    const g2 = unique("Vizinho");
    const title = unique("Apagar-me");
    await apiAction(request, await apiGoal(request, g1), title);
    await apiGoal(request, g2);
    await openPdi(page);

    await addIn(page, g2).click();
    await expect(page.getByLabel("Ação", { exact: true })).toBeFocused();
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(addIn(page, g2)).toBeFocused();

    await actionChoose(page, title, "Editar");
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(actionMenu(page, title)).toBeFocused();

    await expandAction(page, title);
    await chooseByKeyboard(actionMenu(page, title), "Excluir");
    await page.getByRole("alertdialog").getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByText(title, { exact: true })).toHaveCount(0);
    await expect(addIn(page, g1)).toBeFocused();
  });

  test("Critério 5 · Em 390 px, com o formulário aberto, não há rolagem lateral", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const goal = unique(`Objetivo bem comprido ${"palavra ".repeat(12)}`);
    await apiGoal(request, goal);
    await openPdi(page);
    await addIn(page, goal).click();
    await expect(page.getByLabel("Prazo", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
