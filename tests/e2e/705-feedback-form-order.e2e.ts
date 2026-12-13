// Ticket 705 · Validação: o formulário de EDITAR Feedback segue a nova ordem (foco, Tab, erros) e a
// linha da conversa (704) acompanha a edição, também num celular. O formulário novo está no teste do 701.
// O banco do teste é compartilhado: nomes únicos.
import { expect, type Page, test } from "@playwright/test";
import { choose } from "./records-menu.ts";

const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

/** Nome curto do controle com foco: id do campo ou texto do botão. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    return el.id || el.textContent?.trim() || el.tagName;
  });

test("Critérios 1 a 4 · Editar: abre no Título, Tab na ordem nova, erro foca o primeiro campo; no celular a linha muda ao tirar a pessoa", async ({
  page,
  request,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const said = unique("Editar 705");
  const giver = "Maria Aparecida dos Santos Albuquerque de Vasconcelos Figueiredo";
  const res = await request.post("/api/feedbacks", {
    data: { date: "3000-02-02", title: said, said, giver, context: "one_on_one" },
    headers: { origin: baseURL as string },
  });
  expect(res.status(), await res.text()).toBe(201);

  await page.goto("/#feedbacks");
  const row = page.getByRole("listitem").filter({ hasText: said });
  await expect(row).toContainText(`1:1 com ${giver}`);
  const noSideScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(await noSideScroll()).toBe(true);

  await choose(page, "Feedback", said, "Editar");
  const drawer = page.getByRole("dialog");
  const titleField = drawer.getByLabel("Título", { exact: true });
  await expect(titleField).toBeFocused();

  const order: string[] = [await focused(page)];
  for (let i = 0; i < 20 && order.at(-1) !== "Informal"; i++) {
    await page.keyboard.press("Tab");
    const now = await focused(page);
    if (now !== order.at(-1)) order.push(now); // a data tem várias paradas (dia, mês, ano)
  }
  expect(order).toEqual([
    "f-feedback-title",
    "f-feedback-said",
    "Elogio",
    "Ponto de melhoria",
    "f-feedback-date",
    "Quer contar mais?",
    "f-feedback-giver",
    "1:1",
    "Avaliação",
    "Informal",
  ]);

  const saidField = drawer.getByLabel("O que disseram?", { exact: true });
  const date = drawer.getByLabel("Quando?", { exact: true });
  await saidField.fill("");
  await date.fill("");
  await page.keyboard.press("Control+Enter");
  await expect(saidField).toBeFocused();
  await saidField.fill(said);
  await page.keyboard.press("Control+Enter");
  await expect(date).toBeFocused();
  await date.fill("3000-02-02");
  await drawer.getByLabel("De quem?", { exact: true }).fill("");
  await page.keyboard.press("Control+Enter");
  await expect(drawer).toBeHidden();

  await expect(row.locator(".meta").first()).toHaveText("1:1");
  await expect(row).not.toContainText(" com ");
  expect(await noSideScroll()).toBe(true);
});
