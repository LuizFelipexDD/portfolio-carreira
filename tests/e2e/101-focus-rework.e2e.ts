// Ticket 101 · Reconferência após o retrabalho 1 (cbd08be).
// (a) O mesmo cuidado do D-02 do 102: com a confirmação de apagar Entrega aberta, Tab e Shift+Tab não saem dela
//     para o topo ("Pular para o conteúdo", "+ Registrar") nem para o menu (SYSTEM.md: o resto da página fica inert).
// (b) A Lixeira agora carrega à parte: com uma das listas atrasada, o foco depois de apagar e de restaurar
//     ainda vai ao lugar certo e nunca fica no <body>.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

async function createViaApi(request: APIRequestContext, baseURL: string, title: string) {
  const res = await request.post("/api/deliveries", { data: { date: today, title }, headers: { origin: baseURL } });
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: number };
}

async function deleteViaApi(request: APIRequestContext, baseURL: string, id: number) {
  const res = await request.delete(`/api/deliveries/${id}`, { data: {}, headers: { origin: baseURL } });
  expect(res.ok()).toBe(true);
}

const focusedName = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? "");

/** O foco está na confirmação, ou no <body> (o navegador passa por ele ao dar a volta); nunca no resto da página. */
const focusInDialogOrBody = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return "body";
    return el.closest("[role=alertdialog]") ? "dialog" : `fora: ${el.textContent?.trim() || el.tagName}`;
  });

/** Atrasa só as respostas GET dessa rota, para a outra lista chegar antes. */
async function delayGet(page: Page, url: string, ms: number) {
  await page.route(url, async (route) => {
    if (route.request().method() === "GET") await new Promise((r) => setTimeout(r, ms));
    await route.continue();
  });
}

test.describe("101 · Reconferência do foco (retrabalho 1)", () => {
  for (const key of ["Tab", "Shift+Tab"] as const) {
    test(`D-02 do 102 · Com a confirmação de apagar Entrega aberta, ${key} não sai dela`, async ({
      page,
      request,
      baseURL,
    }) => {
      const title = unique(`Preso com ${key}`);
      await createViaApi(request, baseURL ?? "", title);
      await page.goto("/#entregas");
      await page.getByRole("button", { name: `Apagar Entrega ${title}` }).focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("alertdialog");
      await expect(dialog.getByRole("button", { name: "Cancelar", exact: true })).toBeFocused();

      for (let i = 0; i < 6; i++) {
        await page.keyboard.press(key);
        expect(await focusInDialogOrBody(page), `${key} nº ${i + 1}`).not.toMatch(/^fora/);
      }
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    });
  }

  test("Lixeira lenta · depois de apagar, o foco vai ao Apagar da Entrega seguinte sem esperar a Lixeira", async ({
    page,
    request,
    baseURL,
  }) => {
    const stays = unique("Fica com a Lixeira lenta");
    const gone = unique("Sai com a Lixeira lenta");
    await createViaApi(request, baseURL ?? "", stays);
    await createViaApi(request, baseURL ?? "", gone);
    await page.goto("/#entregas");
    await expect(page.getByRole("button", { name: `Apagar Entrega ${gone}` })).toBeVisible();
    await delayGet(page, "**/api/trash", 2_500);

    await page.getByRole("button", { name: `Apagar Entrega ${gone}` }).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("alertdialog").getByRole("button", { name: "Apagar", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.getByText(gone, { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: `Apagar Entrega ${stays}` })).toBeFocused({ timeout: 1_500 });
  });

  test("Entregas lentas · depois de restaurar, o foco fica na Lixeira e não cai no body", async ({
    page,
    request,
    baseURL,
  }) => {
    const first = unique("Restaurar com Entregas lentas");
    const second = unique("Continua na Lixeira");
    const a = await createViaApi(request, baseURL ?? "", second);
    const b = await createViaApi(request, baseURL ?? "", first);
    await deleteViaApi(request, baseURL ?? "", a.id);
    await deleteViaApi(request, baseURL ?? "", b.id);
    await page.goto("/#lixeira");
    await expect(page.getByRole("button", { name: `Restaurar ${first}` })).toBeVisible();
    await delayGet(page, "**/api/deliveries", 2_500);

    await page.getByRole("button", { name: `Restaurar ${first}` }).focus();
    await page.keyboard.press("Enter");

    await expect(page.getByRole("button", { name: `Restaurar ${first}` })).toHaveCount(0, { timeout: 1_500 });
    await expect.poll(() => focusedName(page), { timeout: 1_500 }).toMatch(/^Restaurar |^Lixeira$/);
    await expect.poll(() => page.evaluate(() => document.activeElement === document.body)).toBe(false);
  });
});
