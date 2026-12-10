// Ticket 401 · PDI mais limpo: Ação recolhível (título + seta) e menu de 3 pontinhos com Editar e Excluir
// no Objetivo e na Ação. Cada teste zera o PDI pela API antes; seletores por papel e nome exato.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { actionMenu, actionToggle, choose, expandAction, goalMenu, resetPdi } from "./pdi-compat.ts";

const SHORT = "Curto prazo · até 6 meses";
const TZ = "America/Sao_Paulo";
const dayIn = (offsetDays: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + offsetDays * 86_400_000));
const unique = (label: string) => `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

let origin = "";
async function apiGoal(request: APIRequestContext, text: string) {
  const res = await request.post("/api/pdi/goals", { data: { term: "short", text }, headers: { origin } });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { id: number }).id;
}
async function apiAction(request: APIRequestContext, goalId: number, title: string, dueDate = dayIn(30)) {
  const res = await request.post("/api/pdi/actions", { data: { goalId, title, dueDate }, headers: { origin } });
  expect(res.status()).toBe(201);
}
async function openPdi(page: Page) {
  await page.goto("/#pdi");
  await expect(page.getByRole("heading", { level: 1, name: "Seu PDI", exact: true })).toBeVisible();
}
const menuItem = (page: Page, name: "Editar" | "Excluir") => page.getByRole("menuitem", { name, exact: true });

test.beforeEach(async ({ request, baseURL }) => {
  origin = baseURL ?? "";
  await resetPdi(request, origin);
});

test.describe("401 · Cartões do PDI", () => {
  test("Critérios 1, 2 e 4 · Ação começa recolhida; seta ou título abrem e fecham; menu só aberta", async ({
    page,
    request,
  }) => {
    const goal = unique("Objetivo");
    const title = unique("Ler um livro");
    await apiAction(request, await apiGoal(request, goal), title);
    await openPdi(page);

    const toggle = actionToggle(page, title);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByText(/^Prazo: /)).toBeHidden();
    await expect(page.getByRole("group", { name: `Situação de ${title}`, exact: true })).toHaveCount(0);
    await expect(actionMenu(page, title)).toHaveCount(0);

    await toggle.click(); // clique no título
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText(`Prazo: ${dayIn(30).split("-").reverse().join("/")}`, { exact: true })).toBeVisible();
    await expect(page.getByRole("group", { name: `Situação de ${title}`, exact: true })).toBeVisible();
    await expect(actionMenu(page, title)).toBeVisible();
    await expect(page.getByRole("button", { name: `Editar Ação ${title}`, exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: `Apagar Ação ${title}`, exact: true })).toHaveCount(0);

    // A seta fica à direita do título, no canto de cima; clicar nela recolhe.
    const arrow = toggle.locator("[aria-hidden=true]");
    const [a, t] = [await arrow.boundingBox(), await page.getByText(title, { exact: true }).boundingBox()];
    expect(a && t && a.x > t.x).toBe(true);
    await arrow.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(actionMenu(page, title)).toHaveCount(0);
  });

  test("Atrasada recolhida: borda e nome com Atrasada; aberta mostra a etiqueta", async ({ page, request }) => {
    const title = unique("Venceu");
    await apiAction(request, await apiGoal(request, unique("Objetivo")), title, dayIn(-2));
    await openPdi(page);
    const toggle = actionToggle(page, title);
    await expect(toggle).toHaveAccessibleName(/Atrasada$/);
    await toggle.click();
    await expect(page.getByText("Atrasada", { exact: true })).toBeVisible();
  });

  test("Critério 3 · Objetivo sem Editar/Apagar soltos; 3 pontinhos com Editar e Excluir", async ({
    page,
    request,
  }) => {
    const goal = unique("Chegar a Sênior");
    await apiGoal(request, goal);
    await openPdi(page);
    await expect(page.getByRole("button", { name: `Editar Objetivo ${goal}`, exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: `Apagar Objetivo ${goal}`, exact: true })).toHaveCount(0);
    const menu = goalMenu(page, goal);
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(["Editar", "Excluir"]);
  });

  test("Critério 5 · Editar e Excluir pelo menu fazem o mesmo de antes", async ({ page, request }) => {
    const goal = unique("Objetivo");
    const title = unique("Ação");
    await apiAction(request, await apiGoal(request, goal), title);
    await openPdi(page);

    await choose(goalMenu(page, goal), "Editar");
    await expect(page.getByLabel("Objetivo", { exact: true })).toHaveValue(goal);
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(goalMenu(page, goal)).toBeFocused();

    await expandAction(page, title);
    await choose(actionMenu(page, title), "Excluir");
    const dialog = page.getByRole("alertdialog", { name: "Apagar a Ação do PDI?", exact: true });
    await expect(dialog).toContainText(`“${title}” vai para a Lixeira por 30 dias. Lá você pode restaurar.`);
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(actionMenu(page, title)).toBeFocused();

    await choose(goalMenu(page, goal), "Excluir");
    const goalDialog = page.getByRole("alertdialog", { name: "Apagar o Objetivo?", exact: true });
    await expect(goalDialog).toContainText("A 1 Ação dele vai junto e volta junto.");
    await goalDialog.getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByText("Objetivo apagado. Ele e as suas Ações estão na Lixeira.")).toBeVisible();
  });

  test("Critério 6 · Sem 'Objetivo: nome' na tela PDI; no Painel continua", async ({ page, request }) => {
    const goal = unique("Comunicação");
    const title = unique("Apresentar");
    await apiAction(request, await apiGoal(request, goal), title);
    await openPdi(page);
    await expandAction(page, title);
    await expect(page.getByText(`Objetivo: ${goal}`, { exact: true })).toHaveCount(0);
    await page.goto("/");
    await expect(
      page.getByRole("region", { name: "O que fazer", exact: true }).getByRole("listitem").filter({ hasText: title }),
    ).toContainText(`Objetivo: ${goal}`);
  });

  test("Critério 7 · Menu pelo teclado: Enter e Espaço abrem, Esc fecha e devolve o foco; clique fora fecha; um por vez", async ({
    page,
    request,
  }) => {
    const g1 = unique("Primeiro");
    const g2 = unique("Segundo");
    await apiGoal(request, g1);
    await apiGoal(request, g2);
    await openPdi(page);
    const m1 = goalMenu(page, g1);
    const m2 = goalMenu(page, g2);

    for (const key of ["Enter", " "]) {
      await m1.focus();
      await page.keyboard.press(key);
      await expect(menuItem(page, "Editar")).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(menuItem(page, "Excluir")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expect(m1).toBeFocused();
    }

    await m1.click();
    await m2.click();
    await expect(page.getByRole("menu")).toHaveCount(1);
    await expect(m1).toHaveAttribute("aria-expanded", "false");
    await expect(m2).toHaveAttribute("aria-expanded", "true");

    await page.getByRole("heading", { level: 1, name: "Seu PDI" }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);

    // Não é cortado pela borda do cartão: o item de baixo recebe o clique de verdade.
    await m2.click();
    const box = await menuItem(page, "Excluir").boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.textContent ?? "", [
      box.x + box.width / 2,
      box.y + box.height / 2,
    ] as const);
    expect(hit).toBe("Excluir");
  });

  test("Critério 8 · Aberta continua aberta depois de mudar a situação e de salvar; Ação nova nasce recolhida", async ({
    page,
    request,
  }) => {
    const goal = unique("Objetivo");
    const title = unique("Fazer");
    await apiAction(request, await apiGoal(request, goal), title);
    await openPdi(page);
    await expandAction(page, title);

    await page
      .getByRole("group", { name: `Situação de ${title}`, exact: true })
      .getByRole("button", { name: "Em andamento", exact: true })
      .click();
    await expect(
      page
        .getByRole("group", { name: `Situação de ${title}`, exact: true })
        .getByRole("button", { name: "Em andamento" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(actionToggle(page, title)).toHaveAttribute("aria-expanded", "true");

    const renamed = unique("Renomeada");
    await choose(actionMenu(page, title), "Editar");
    await page.getByLabel("Ação", { exact: true }).fill(renamed);
    await page.getByRole("button", { name: "Salvar Ação", exact: true }).click();
    await expect(actionToggle(page, renamed)).toHaveAttribute("aria-expanded", "true");
    await expect(actionMenu(page, renamed)).toBeFocused();

    const fresh = unique("Nova");
    await page.getByRole("region", { name: SHORT }).getByRole("button", { name: "+ Nova Ação do PDI" }).click();
    await page.getByLabel("Ação", { exact: true }).fill(fresh);
    await page.getByLabel("Prazo", { exact: true }).fill(dayIn(5));
    await page.getByRole("button", { name: "Adicionar Ação", exact: true }).click();
    await expect(actionToggle(page, fresh)).toHaveAttribute("aria-expanded", "false");
    await expect(actionToggle(page, fresh)).toBeFocused();
  });

  test("Critério 9 · 390 px: sem rolagem lateral; menu do Objetivo dentro da tela, com 44 px", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const goal = unique(`Objetivo bem comprido ${"z".repeat(80)}`);
    await apiAction(request, await apiGoal(request, goal), unique("Ação"));
    await openPdi(page);
    const menu = goalMenu(page, goal);
    await menu.click();
    for (const control of [menu, menuItem(page, "Editar"), menuItem(page, "Excluir")]) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      if (!box) return;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    const { scroll, width } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: document.documentElement.clientWidth,
    }));
    expect(scroll).toBeLessThanOrEqual(width);
  });
});
