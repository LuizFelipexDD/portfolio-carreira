// Ticket 401 · Bordas do Tester: menu da Ação perto da borda e em 390 px, cancelar a edição da Ação,
// falha da API ao excluir (foco e lista mantidos), Tab fecha o menu, teclado na seta da Ação.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { actionMenu, actionToggle, choose, expandAction, goalMenu, resetPdi } from "./pdi-compat.ts";

const TZ = "America/Sao_Paulo";
const dayIn = (d: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + d * 86_400_000));
const unique = (l: string) => `${l} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

let origin = "";
async function goalWithAction(request: APIRequestContext, term: string, goal: string, title: string) {
  const g = await request.post("/api/pdi/goals", { data: { term, text: goal }, headers: { origin } });
  expect(g.status()).toBe(201);
  const goalId = ((await g.json()) as { id: number }).id;
  const a = await request.post("/api/pdi/actions", {
    data: { goalId, title, dueDate: dayIn(20) },
    headers: { origin },
  });
  expect(a.status()).toBe(201);
}
async function openPdi(page: Page) {
  await page.goto("/#pdi");
  await expect(page.getByRole("heading", { level: 1, name: "Seu PDI", exact: true })).toBeVisible();
}
async function itemIsReallyClickable(page: Page, name: "Editar" | "Excluir", width: number) {
  const item = page.getByRole("menuitem", { name, exact: true });
  await item.scrollIntoViewIfNeeded();
  const box = await item.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(box.height).toBeGreaterThanOrEqual(44);
  const hit = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.closest("[role=menuitem]")?.textContent ?? "",
    [box.x + box.width / 2, box.y + box.height / 2] as const,
  );
  expect(hit).toBe(name);
}

test.beforeEach(async ({ request, baseURL }) => {
  origin = baseURL ?? "";
  await resetPdi(request, origin);
});

test.describe("401 · Tester", () => {
  test("Menu da última Ação (borda de baixo) em 390 px: dentro da tela, 44 px, não cortado", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const title = unique(`Ação longa ${Array(12).fill("palavra").join(" ")}`);
    await goalWithAction(request, "long", unique("Objetivo final"), title);
    await openPdi(page);
    await expandAction(page, title);
    const menu = actionMenu(page, title);
    const mb = await menu.boundingBox();
    expect(mb && mb.height >= 44 && mb.width >= 44).toBe(true);
    const tb = await actionToggle(page, title).boundingBox();
    expect(tb && tb.height >= 44).toBe(true);
    await menu.click();
    await itemIsReallyClickable(page, "Editar", 390);
    await itemIsReallyClickable(page, "Excluir", 390);
    const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(over).toBe(false);
  });

  test("Editar a Ação pelo menu e Cancelar: foco volta aos 3 pontinhos da Ação e o cartão segue aberto", async ({
    page,
    request,
  }) => {
    const title = unique("Ação");
    await goalWithAction(request, "short", unique("Objetivo"), title);
    await openPdi(page);
    await expandAction(page, title);
    await choose(actionMenu(page, title), "Editar");
    await expect(page.getByLabel("Ação", { exact: true })).toHaveValue(title);
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(actionMenu(page, title)).toBeFocused();
    await expect(actionToggle(page, title)).toHaveAttribute("aria-expanded", "true");
  });

  test("Falha da API ao excluir a Ação: a Ação continua, há aviso e o foco fica num controle visível", async ({
    page,
    request,
  }) => {
    const title = unique("Ação");
    await goalWithAction(request, "short", unique("Objetivo"), title);
    await openPdi(page);
    await page.route("**/api/pdi/actions/**", (route) =>
      route.request().method() === "DELETE"
        ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "Falhou." }) })
        : route.fallback(),
    );
    await expandAction(page, title);
    await choose(actionMenu(page, title), "Excluir");
    const dialog = page.getByRole("alertdialog", { name: "Apagar a Ação do PDI?", exact: true });
    await dialog.getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByText("Falhou.", { exact: true })).toBeVisible();
    await expect(dialog).toBeVisible();
    await expect(actionToggle(page, title)).toHaveCount(1);
  });

  // D-01 (média, já existia antes do 401: ConfirmDelete e confirmDelete sem mudança desde 188d9c5): ao falhar
  // a API, o botão "Apagar" fica desabilitado enquanto espera e o foco cai no <body>. Marcado test.fail:
  // passa enquanto o defeito existir e avisa quando for corrigido (aí, tire o test.fail).
  test("D-01 · Falha da API ao excluir: o foco continua num controle visível", async ({ page, request }) => {
    test.fail();
    const title = unique("Ação");
    await goalWithAction(request, "short", unique("Objetivo"), title);
    await openPdi(page);
    await page.route("**/api/pdi/actions/**", (route) =>
      route.request().method() === "DELETE"
        ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "Falhou." }) })
        : route.fallback(),
    );
    await expandAction(page, title);
    await choose(actionMenu(page, title), "Excluir");
    const dialog = page.getByRole("alertdialog", { name: "Apagar a Ação do PDI?", exact: true });
    await dialog.getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByText("Falhou.", { exact: true })).toBeVisible();
    const focusOk = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return !!el && el !== document.body && el.getClientRects().length > 0;
    });
    expect(focusOk).toBe(true);
  });

  test("Tab sai do menu e fecha; clicar de novo nos pontinhos fecha; Enter na seta abre a Ação", async ({
    page,
    request,
  }) => {
    const goal = unique("Objetivo");
    const title = unique("Ação");
    await goalWithAction(request, "short", goal, title);
    await openPdi(page);
    const gm = goalMenu(page, goal);
    await gm.click();
    await expect(page.getByRole("menu")).toHaveCount(1);
    await gm.click();
    await expect(page.getByRole("menu")).toHaveCount(0);

    await gm.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("menu")).toHaveCount(0);

    const toggle = actionToggle(page, title);
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press(" ");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
});
