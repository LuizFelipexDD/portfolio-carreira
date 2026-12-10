// Ticket 102 · Validação final (Tester): a Ação do PDI passando pela Lixeira só com o teclado, e a Lixeira a 390 px.
// Regras de docs/design/SYSTEM.md: confirmação com foco em Cancelar; depois de apagar, "Ação apagada." e foco em
// "+ Ação neste Objetivo" do mesmo Objetivo (402); na Lixeira, etiqueta "Ação do PDI · <bloco>" e "Apagada em dd/mm/aaaa · sai
// de vez em N dias"; restaurar diz "Ação restaurada.", a Ação volta ao seu bloco e o foco nunca fica no <body>.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { actionMenu, addActionInGoal, chooseByKeyboard, ensureGoal, expandAction, postAction } from "./pdi-compat.ts";

const TZ = "America/Sao_Paulo";
const dayIn = (offsetDays: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + offsetDays * 86_400_000));
const todayBr = () => new Intl.DateTimeFormat("pt-BR", { timeZone: TZ }).format(new Date());
const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const MEDIUM = "Médio prazo · 6 a 18 meses";

async function apiCreate(request: APIRequestContext, baseURL: string, term: string, title: string) {
  const res = await postAction(request, baseURL, { term, title, dueDate: dayIn(200) }); // 302: via Objetivo
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: number };
}

const focusOnBody = (page: Page) => page.evaluate(() => document.activeElement === document.body);
const focusedName = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? "");

async function noHorizontalScroll(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: document.documentElement.clientWidth,
  }));
  expect(scroll, "a página passou da largura da tela").toBeLessThanOrEqual(width);
}

test.describe("102 · Ação do PDI pela Lixeira, teclado e 390 px", () => {
  test("Teclado · apagar a Ação do Médio prazo, achá-la na Lixeira com o bloco e restaurá-la ao mesmo bloco", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Ação ida e volta");
    await apiCreate(request, baseURL ?? "", "medium", title);
    const goalId = await ensureGoal(request, baseURL ?? "", "medium");
    await page.goto("/#pdi");
    const medium = page.getByRole("region", { name: MEDIUM });

    await expandAction(medium, title); // 401: abrir o cartão e escolher Excluir no menu, pelo teclado
    await chooseByKeyboard(actionMenu(medium, title), "Excluir");
    const dialog = page.getByRole("alertdialog", { name: "Apagar a Ação do PDI?" });
    await expect(dialog.getByRole("button", { name: "Cancelar", exact: true })).toBeFocused();
    await expect(dialog).toContainText(`“${title}” vai para a Lixeira por 30 dias. Lá você pode restaurar.`);
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: "Apagar", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Ação apagada.");
    await expect(addActionInGoal(medium, goalId)).toBeFocused(); // 402: o do mesmo Objetivo
    await expect(medium.getByText(title, { exact: true })).toHaveCount(0);

    // A Lixeira pelo menu, na mesma página (sem recarregar).
    await page.getByRole("link", { name: "Lixeira" }).click();
    const row = page.locator("li.entry").filter({ hasText: title });
    await expect(row.locator(".tipo")).toHaveText("Ação do PDI · Médio prazo");
    await expect(row).toContainText(new RegExp(`Apagada em ${todayBr()} · sai de vez em (29|30) dias`));

    await row.getByRole("button", { name: `Restaurar ${title}` }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Ação restaurada.");
    await expect(row).toHaveCount(0);
    await expect.poll(() => focusOnBody(page)).toBe(false);
    await expect.poll(() => focusedName(page)).toMatch(/^Restaurar |^Lixeira$/);

    await page.getByRole("link", { name: "PDI", exact: true }).click();
    await expect(page.getByRole("region", { name: MEDIUM }).getByText(title, { exact: true })).toBeVisible();
  });

  test("390 px · a Lixeira com uma Ação de título longo cabe na tela, com etiqueta e Restaurar visíveis", async ({
    page,
    request,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const title = unique(`Ação com um título bem comprido para ver se a linha quebra ${"y".repeat(60)}`);
    const { id } = await apiCreate(request, baseURL ?? "", "long", title);
    const del = await request.delete(`/api/pdi/actions/${id}`, { data: {}, headers: { origin: baseURL ?? "" } });
    expect(del.status()).toBe(204);

    await page.goto("/#lixeira");
    const row = page.locator("li.entry").filter({ hasText: title });
    await expect(row.locator(".tipo")).toHaveText("Ação do PDI · Longo prazo");
    for (const target of [row.locator(".tipo"), row.getByRole("button", { name: `Restaurar ${title}` })]) {
      const box = await target.boundingBox();
      expect(box).not.toBeNull();
      if (!box) return;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    }
    await noHorizontalScroll(page);
    await page.screenshot({ path: ".tmp/tester-102/m3/lixeira-acao-390.png", fullPage: true });
  });
});
