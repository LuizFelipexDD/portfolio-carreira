// Ticket 102 · Momento 2: teclado, foco e celular (390 px) na tela PDI.
// Regras de docs/design/SYSTEM.md: confirmação abre com foco em Cancelar, o resto da página fica inert,
// Esc/Cancelar/clique fora fecham sem mudar nada; depois de uma ação o foco nunca fica no <body>;
// depois de apagar a Ação, o foco vai para "+ Ação neste Objetivo" do mesmo Objetivo (402). Títulos únicos, sem ordem.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import {
  actionChoose,
  actionMenu,
  actionToggle,
  addActionIn,
  addActionInGoal,
  chooseByKeyboard,
  ensureGoal,
  expandAction,
  goalMenu,
  postAction,
} from "./pdi-compat.ts";

const TZ = "America/Sao_Paulo";
const dayIn = (offsetDays: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + offsetDays * 86_400_000));
const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const SHORT = "Curto prazo · até 6 meses";
const MEDIUM = "Médio prazo · 6 a 18 meses";
const LONG = "Longo prazo · mais de 18 meses";

async function apiCreate(request: APIRequestContext, baseURL: string, term: string, title: string) {
  const res = await postAction(request, baseURL, { term, title, dueDate: dayIn(30) }); // 302: via Objetivo
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: number };
}

async function openPdi(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "PDI", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Seu PDI" })).toBeVisible();
}

const focusedTag = (page: Page) => page.evaluate(() => document.activeElement?.tagName ?? "NONE");
/** Dentro da confirmação, ou no <body> quando o Tab dá a volta para a barra do navegador. Nunca na página atrás. */
const focusStaysInDialog = (page: Page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return !a || a === document.body || !!a.closest('[role="alertdialog"]');
  });

async function noHorizontalScroll(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: document.documentElement.clientWidth,
  }));
  expect(scroll, "a página passou da largura da tela").toBeLessThanOrEqual(width);
}

test.describe("102 · Teclado, foco e 390 px", () => {
  // 302: o prazo tem vários Objetivos; "+ Novo Objetivo" abre o campo "Objetivo" e "Adicionar Objetivo" salva.
  test("Teclado · escrever o objetivo só com o teclado salva e o foco fica no botão do objetivo", async ({ page }) => {
    const goal = unique("Objetivo pelo teclado");
    await openPdi(page);
    const region = page.getByRole("region", { name: LONG });
    const edit = goalMenu(region, goal); // 401: Editar fica no menu de 3 pontinhos do Objetivo

    await region.getByRole("button", { name: "+ Novo Objetivo" }).focus();
    await page.keyboard.press("Enter");
    const box = region.getByLabel("Objetivo", { exact: true });
    await expect(box).toBeFocused();
    await box.fill(goal);
    const save = page.getByRole("button", { name: "Adicionar Objetivo" });
    for (let i = 0; i < 3 && !(await save.evaluate((b) => b === document.activeElement)); i++) {
      await page.keyboard.press("Tab");
    }
    await expect(save).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(region.getByText(goal)).toBeVisible();
    await expect(edit).toBeFocused();
  });

  test("Teclado · criar Ação e marcar Feita só com o teclado, sem o foco cair no body", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Ação pelo teclado");
    const goalId = await ensureGoal(request, baseURL ?? "", "short");
    await openPdi(page);
    const region = page.getByRole("region", { name: SHORT });

    await addActionInGoal(region, goalId).focus(); // 402: a Ação nasce dentro do Objetivo
    await page.keyboard.press("Enter");
    const titleField = page.getByLabel("Ação", { exact: true });
    await expect(titleField).toBeFocused();
    await titleField.fill(title);
    await page.getByLabel("Prazo", { exact: true }).fill(dayIn(10));
    await page.keyboard.press("Enter");

    // 401: a Ação nova nasce recolhida e o foco fica no título dela; Enter abre o cartão.
    const toggle = actionToggle(page, title);
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    const done = page.getByRole("group", { name: `Situação de ${title}` }).getByRole("button", { name: "Feita" });
    await done.focus();
    await page.keyboard.press("Enter");
    await expect(done).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => focusedTag(page)).not.toBe("BODY");
  });

  // D-02 (Momento 2): em d0be571 o Tab sai da confirmação e chega em "Pular para o conteúdo" e "+ Registrar"
  // (SYSTEM.md: "o resto da página fica inert, como na gaveta").
  test("D-02 · a confirmação abre em Cancelar e o Tab não chega na página atrás dela (o resto fica inert)", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Tab preso na confirmação");
    await apiCreate(request, baseURL ?? "", "medium", title);
    await openPdi(page);

    await expandAction(page, title);
    await chooseByKeyboard(actionMenu(page, title), "Excluir");
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeFocused();

    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      expect(await focusStaysInDialog(page), `Tab ${i + 1} chegou na página atrás da confirmação`).toBe(true);
    }
  });

  // Mesmo caso do D-01 do 101: nos 3 jeitos de fechar, o foco volta ao "Apagar" da Ação (passa em d0be571).
  for (const how of ["Esc", "Cancelar", "clique fora"] as const) {
    test(`Foco (D-01 do 101) · Quando fecho a confirmação de apagar Ação com ${how}, o foco volta ao Apagar e a Ação fica`, async ({
      page,
      request,
      baseURL,
    }) => {
      const title = unique(`Fechar Ação com ${how}`);
      await apiCreate(request, baseURL ?? "", "medium", title);
      await openPdi(page);
      await expandAction(page, title);
      const del = actionMenu(page, title); // 401: o foco volta aos 3 pontinhos de onde saiu o Excluir
      await chooseByKeyboard(del, "Excluir");
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();

      if (how === "Esc") await page.keyboard.press("Escape");
      else if (how === "Cancelar") await dialog.getByRole("button", { name: "Cancelar" }).press("Enter");
      else await page.mouse.click(5, 5);

      await expect(dialog).toBeHidden();
      await expect(del).toBeFocused();
      await page.reload();
      await expandAction(page, title);
      await expect(actionMenu(page, title)).toBeVisible();
    });
  }

  test("Foco · depois de apagar pelo teclado, o foco vai para + Ação neste Objetivo do mesmo Objetivo", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Apagar Ação pelo teclado");
    await apiCreate(request, baseURL ?? "", "long", title);
    const goalId = await ensureGoal(request, baseURL ?? "", "long");
    await openPdi(page);

    await expandAction(page, title);
    await chooseByKeyboard(actionMenu(page, title), "Excluir");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("alertdialog").getByRole("button", { name: "Apagar" })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.getByText(title, { exact: true })).toHaveCount(0);
    await expect(addActionInGoal(page.getByRole("region", { name: LONG }), goalId)).toBeFocused();
  });

  test("390 px · blocos, formulário da Ação e confirmação cabem na tela", async ({ page, request, baseURL }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const long = unique(`Ação com um título bem comprido para ver se quebra a linha ${"y".repeat(60)}`);
    await apiCreate(request, baseURL ?? "", "medium", long);
    await openPdi(page);
    await noHorizontalScroll(page);

    // 401: seta e 3 pontinhos no lugar de Editar/Apagar; com 44 px e dentro da tela, assim como os itens do menu.
    await expandAction(page, long);
    const menu = actionMenu(page, long);
    await menu.click();
    const controls = [
      ["seta", actionToggle(page, long).locator(".pdi-chev")],
      ["3 pontinhos", menu],
      ["Editar", page.getByRole("menuitem", { name: "Editar", exact: true })],
      ["Excluir", page.getByRole("menuitem", { name: "Excluir", exact: true })],
    ] as const;
    for (const [name, control] of controls) {
      const box = await control.boundingBox();
      expect(box, `${name} sem caixa`).not.toBeNull();
      if (!box) return;
      expect(box.x, `${name} passou da borda`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${name} passou da borda`).toBeLessThanOrEqual(390);
      expect(box.height, `${name} menor que 44 px`).toBeGreaterThanOrEqual(44);
    }
    await noHorizontalScroll(page);
    await page.keyboard.press("Escape");
    const group = await page.getByRole("group", { name: `Situação de ${long}` }).boundingBox();
    expect(group).not.toBeNull();
    if (group) expect(group.x + group.width).toBeLessThanOrEqual(390);

    await addActionIn(page.getByRole("region", { name: MEDIUM })).click();
    await expect(page.getByLabel("Ação", { exact: true })).toBeInViewport();
    await noHorizontalScroll(page);
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();

    await actionChoose(page, long, "Excluir");
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await noHorizontalScroll(page);
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await page.screenshot({ path: ".tmp/tester-102/m2/pdi-390.png", fullPage: true });
  });
});
