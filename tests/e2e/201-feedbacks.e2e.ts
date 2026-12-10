// Ticket 201 · Testes de aceitação na costura da Tela (escritos ANTES do código; ticket de risco).
// Textos do protótipo docs/design/prototypes/M2/index.html e da seção 9 do SYSTEM.md: menu "Feedbacks" (#feedbacks),
// "+ Registrar" com seletor Entrega | Feedback, "Quando?", "O que disseram?", "Quer contar mais?" > "De quem?",
// tipo "Elogio | Ponto de melhoria" (aria-pressed), "Salvar Feedback", "Editar Feedback …", "Apagar Feedback …",
// confirmação "Apagar o Feedback?" com foco em Cancelar, Lixeira com etiqueta "Feedback", Painel "Feedbacks registrados".
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { choose, dots } from "./records-menu.ts";

const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

async function createViaApi(request: APIRequestContext, baseURL: string, said: string, extra = {}) {
  const res = await request.post("/api/feedbacks", {
    data: { date: today, said, ...extra },
    headers: { origin: baseURL },
  });
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: number };
}
async function apiCount(request: APIRequestContext): Promise<number> {
  const res = await request.get(`/api/dashboard?year=${today.slice(0, 4)}`);
  return (await res.json()).counters.feedbacks;
}
const panelCounter = (page: Page) => page.getByRole("group", { name: /Feedbacks registrados/ });
const dialog = (page: Page) => page.getByRole("dialog");
const confirm = (page: Page) => page.getByRole("alertdialog");

async function openFeedbacks(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Feedbacks", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Feedbacks", exact: true })).toBeVisible();
}
async function openNewFeedback(page: Page) {
  await page.getByRole("button", { name: "Novo registro", exact: true }).click();
  await dialog(page).getByRole("button", { name: "Feedback", exact: true }).click();
}
const focusedInside = (page: Page, role: string) =>
  page.evaluate((r) => {
    const el = document.activeElement;
    if (!el || el === document.body) return "body";
    return el.closest(`[role=${r}]`) ? "dentro" : `fora: ${el.textContent?.trim() || el.tagName}`;
  }, role);

test.describe("201 · Tela · Feedbacks", () => {
  test("Critério 1 e 3 · Registro com data e texto, tipo padrão Elogio; aparece na lista e o Painel sobe", async ({
    page,
    request,
  }) => {
    const said = unique("Ótima condução da reunião");
    const before = await apiCount(request);
    await openFeedbacks(page);
    await openNewFeedback(page);
    await expect(dialog(page).getByRole("button", { name: "Elogio", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await dialog(page).getByLabel("Quando?", { exact: true }).fill(today);
    await dialog(page).getByLabel("O que disseram?", { exact: true }).fill(said);
    await dialog(page).getByRole("button", { name: "Salvar Feedback", exact: true }).click();

    await expect(dialog(page)).toHaveCount(0);
    const item = page.getByRole("listitem").filter({ hasText: said });
    await expect(item).toContainText("Elogio");
    expect(await apiCount(request)).toBe(before + 1);
    await page.goto("/#painel");
    await expect(panelCounter(page)).toContainText(String(before + 1));
    await expect(panelCounter(page)).not.toContainText("—");
  });

  test("Critério 3 · Ponto de melhoria escolhido aparece com o tipo certo na lista", async ({ page }) => {
    const said = unique("Falar mais devagar");
    await openFeedbacks(page);
    await openNewFeedback(page);
    await dialog(page).getByLabel("Quando?", { exact: true }).fill(today);
    await dialog(page).getByLabel("O que disseram?", { exact: true }).fill(said);
    await dialog(page).getByRole("button", { name: "Ponto de melhoria", exact: true }).click();
    await dialog(page).getByRole("button", { name: "Salvar Feedback", exact: true }).click();
    await expect(page.getByRole("listitem").filter({ hasText: said })).toContainText("Ponto de melhoria");
  });

  test("Critério 2 · Sem data e sem texto, avisos em português e nada é salvo", async ({ page, request }) => {
    const before = await apiCount(request);
    await openFeedbacks(page);
    await openNewFeedback(page);
    await dialog(page).getByLabel("Quando?", { exact: true }).fill("");
    await dialog(page).getByRole("button", { name: "Salvar Feedback", exact: true }).click();
    await expect(dialog(page)).toContainText("Escolha a data do Feedback.");
    await expect(dialog(page)).toContainText("Escreva o que foi dito.");
    expect(await apiCount(request)).toBe(before);
  });

  test("Critério 4 · Editar mostra o valor novo na lista", async ({ page, request, baseURL }) => {
    const oldSaid = unique("Texto antigo");
    const newSaid = unique("Texto corrigido");
    await createViaApi(request, baseURL ?? "", oldSaid);
    await openFeedbacks(page);
    await choose(page, "Feedback", oldSaid, "Editar");
    const field = dialog(page).getByLabel("O que disseram?", { exact: true });
    await expect(field).toHaveValue(oldSaid);
    await field.fill(newSaid);
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(page.getByText(newSaid)).toBeVisible();
    await expect(page.getByText(oldSaid)).toHaveCount(0);
  });

  test("Critério 5 e 6 · Cancelar não muda; apagar some e vai à Lixeira como Feedback; restaurar volta", async ({
    page,
    request,
    baseURL,
  }) => {
    const said = unique("Para a Lixeira");
    await createViaApi(request, baseURL ?? "", said);
    const before = await apiCount(request);
    await openFeedbacks(page);
    const del = dots(page, "Feedback", said);

    await choose(page, "Feedback", said, "Excluir");
    await expect(confirm(page)).toContainText("Apagar o Feedback?");
    await expect(confirm(page).getByRole("button", { name: "Cancelar", exact: true })).toBeFocused();
    await confirm(page).getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(del).toBeFocused(); // foco volta ao botão de origem
    expect(await apiCount(request)).toBe(before);

    await choose(page, "Feedback", said, "Excluir");
    await confirm(page).getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByText("Feedback apagado.")).toBeVisible();
    await expect(page.getByText(said)).toHaveCount(0);
    expect(await apiCount(request)).toBe(before - 1);

    await page.getByRole("link", { name: "Lixeira", exact: true }).click();
    const row = page.getByRole("listitem").filter({ hasText: said });
    await expect(row.getByText("Feedback", { exact: true })).toBeVisible();
    await row.getByRole("button", { name: new RegExp(`^Restaurar ${said}`) }).click();
    await expect(page.getByText("Feedback restaurado.")).toBeVisible();
    expect(await apiCount(request)).toBe(before);
    await openFeedbacks(page);
    await expect(page.getByText(said)).toBeVisible();
  });

  for (const key of ["Tab", "Shift+Tab"] as const) {
    test(`Cuidado de tela · Com a gaveta aberta, ${key} não sai dela; Esc fecha e o foco volta a "Novo registro"`, async ({
      page,
    }) => {
      await openFeedbacks(page);
      const origin = page.getByRole("button", { name: "Novo registro", exact: true });
      await openNewFeedback(page);
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press(key);
        expect(await focusedInside(page, "dialog"), `${key} nº ${i + 1}`).not.toMatch(/^fora/);
      }
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);
      await expect(origin).toBeFocused();
    });
  }

  test("Cuidado de tela · Com a confirmação de apagar aberta, Tab não sai dela", async ({ page, request, baseURL }) => {
    const said = unique("Preso no Tab");
    await createViaApi(request, baseURL ?? "", said);
    await openFeedbacks(page);
    await choose(page, "Feedback", said, "Excluir");
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      expect(await focusedInside(page, "alertdialog")).not.toMatch(/^fora/);
    }
  });

  test("Cuidado de tela · Falha ao salvar: aviso em português, gaveta e texto ficam, nada some da lista", async ({
    page,
    request,
    baseURL,
  }) => {
    const kept = unique("Já existente");
    await createViaApi(request, baseURL ?? "", kept);
    await openFeedbacks(page);
    await page.route("**/api/feedbacks", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
        : route.continue(),
    );
    const said = unique("Não pode perder");
    await openNewFeedback(page);
    await dialog(page).getByLabel("Quando?", { exact: true }).fill(today);
    await dialog(page).getByLabel("O que disseram?", { exact: true }).fill(said);
    const save = dialog(page).getByRole("button", { name: "Salvar Feedback", exact: true });
    await save.click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByLabel("O que disseram?", { exact: true })).toHaveValue(said);
    await expect(dialog(page).getByRole("alert")).toHaveText(/[ãçéó]|Não/);
    await expect(page.getByText(kept)).toBeVisible();
  });

  test("Cuidado de tela · Falha ao recarregar a lista: aviso em português e a lista anterior fica", async ({
    page,
    request,
    baseURL,
  }) => {
    const kept = unique("Continua visível");
    await createViaApi(request, baseURL ?? "", kept);
    await openFeedbacks(page);
    await expect(page.getByText(kept)).toBeVisible();
    await page.route("**/api/feedbacks", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
        : route.continue(),
    );
    const said = unique("Gravou mas não recarregou");
    await openNewFeedback(page);
    await dialog(page).getByLabel("Quando?", { exact: true }).fill(today);
    await dialog(page).getByLabel("O que disseram?", { exact: true }).fill(said);
    await dialog(page).getByRole("button", { name: "Salvar Feedback", exact: true }).click();
    await expect(page.getByText(kept)).toBeVisible();
    await expect(page.getByRole("alert").first()).toHaveText(/recarregar|atualizar|lista/i);
    expect(await page.evaluate(() => document.activeElement === document.body), "foco não pode ficar no <body>").toBe(
      false,
    );
  });
});
