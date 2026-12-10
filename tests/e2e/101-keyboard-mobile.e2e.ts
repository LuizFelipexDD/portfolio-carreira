// Ticket 101 · Momento 2: teclado, foco e celular (390 px) em editar, apagar e restaurar.
// Regras de docs/design/SYSTEM.md: confirmação abre com foco em Cancelar e fecha com Esc sem mudar nada;
// o resto da página fica inert; depois de uma ação o foco nunca fica no <body>; nada passa da largura da tela.
// As Entregas entram pela API, com títulos únicos; nenhum teste depende de outro.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { chooseByKeyboard, dots } from "./records-menu.ts";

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

const focusedTag = (page: Page) => page.evaluate(() => document.activeElement?.tagName ?? "NONE");
const focusedName = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? "");

/** Aperta Tab até o botão com esse nome ganhar o foco (só teclado, sem clique). */
async function tabTo(page: Page, name: string, max = 200) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    if ((await focusedName(page)).trim() === name) return;
  }
  throw new Error(`"${name}" não foi alcançado com Tab`);
}

async function noHorizontalScroll(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: document.documentElement.clientWidth,
  }));
  expect(scroll, "a página passou da largura da tela").toBeLessThanOrEqual(width);
}

test.describe("101 · Teclado, foco e 390 px", () => {
  test("Teclado · editar só com Tab e Enter salva o valor novo e o foco volta ao Editar da Entrega", async ({
    page,
    request,
    baseURL,
  }) => {
    const old = unique("Teclado antigo");
    const fresh = unique("Teclado novo");
    await createViaApi(request, baseURL ?? "", old);
    await page.goto("/#entregas");
    await expect(page.getByRole("heading", { level: 1, name: "Entregas" })).toBeVisible();

    await tabTo(page, `Opções da Entrega ${old}`);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter"); // 502: primeiro item do menu é Editar
    const title = page.getByLabel("O que você entregou?");
    await expect(title).toBeFocused();
    await title.fill(fresh);
    await page.keyboard.press("Enter");

    await expect(dots(page, "Entrega", fresh)).toBeFocused();
    await expect(page.getByText(old)).toHaveCount(0);
  });

  test("Foco · a confirmação abre em Cancelar, deixa o resto inert, e Esc fecha sem apagar", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Esc não apaga");
    await createViaApi(request, baseURL ?? "", title);
    await page.goto("/#entregas");

    await chooseByKeyboard(page, "Entrega", title, "Excluir");
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeFocused();
    expect(await page.locator("main").evaluate((m) => m.closest("[inert]") !== null)).toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page.reload();
    await expect(dots(page, "Entrega", title)).toBeVisible();
  });

  // D-01 (Momento 2): em 04cba7a o foco cai no <body> nos 3 jeitos de fechar (SYSTEM.md: "Nunca deixar o foco no <body>").
  for (const how of ["Esc", "Cancelar", "clique fora"] as const) {
    test(`D-01 · Quando fecho a confirmação com ${how}, o foco volta ao Apagar da Entrega`, async ({
      page,
      request,
      baseURL,
    }) => {
      const title = unique(`Fechar com ${how}`);
      await createViaApi(request, baseURL ?? "", title);
      await page.goto("/#entregas");
      const del = dots(page, "Entrega", title);
      await chooseByKeyboard(page, "Entrega", title, "Excluir");
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();

      if (how === "Esc") await page.keyboard.press("Escape");
      else if (how === "Cancelar") await dialog.getByRole("button", { name: "Cancelar" }).press("Enter");
      else await page.mouse.click(5, 5);

      await expect(dialog).toBeHidden();
      await expect(del).toBeFocused();
    });
  }

  test("Foco · depois de apagar pelo teclado, o foco vai para outra Entrega, nunca para o body", async ({
    page,
    request,
    baseURL,
  }) => {
    const gone = unique("Apagar pelo teclado");
    const stays = unique("Fica na lista");
    await createViaApi(request, baseURL ?? "", stays);
    await createViaApi(request, baseURL ?? "", gone);
    await page.goto("/#entregas");

    await chooseByKeyboard(page, "Entrega", gone, "Excluir");
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("alertdialog").getByRole("button", { name: "Apagar" })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.getByText(gone, { exact: true })).toHaveCount(0);
    await expect.poll(() => focusedTag(page)).not.toBe("BODY");
    await expect.poll(() => focusedName(page)).toMatch(/Entrega|Entregas/);
  });

  test("Foco · restaurar pelo teclado devolve a Entrega e o foco não cai no body", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Restaurar pelo teclado");
    const { id } = await createViaApi(request, baseURL ?? "", title);
    await deleteViaApi(request, baseURL ?? "", id);
    await page.goto("/#lixeira");
    await expect(page.getByRole("heading", { level: 1, name: "Lixeira" })).toBeVisible();

    await page.getByRole("button", { name: `Restaurar ${title}` }).focus();
    await page.keyboard.press("Enter");

    await expect(page.getByRole("button", { name: `Restaurar ${title}` })).toHaveCount(0);
    await expect.poll(() => focusedTag(page)).not.toBe("BODY");
    await page.goto("/#entregas");
    await expect(dots(page, "Entrega", title)).toBeVisible();
  });

  test("390 px · Entregas, confirmação e Lixeira cabem na tela, com Editar, Apagar e Restaurar visíveis", async ({
    page,
    request,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const long = unique(`Entrega com um título bem comprido para ver se quebra a linha ${"x".repeat(60)}`);
    const trashed = unique("Na Lixeira no celular");
    await createViaApi(request, baseURL ?? "", long);
    const t = await createViaApi(request, baseURL ?? "", trashed);
    await deleteViaApi(request, baseURL ?? "", t.id);

    await page.goto("/#entregas");
    await expect(page.getByRole("heading", { level: 1, name: "Entregas" })).toBeVisible();
    await noHorizontalScroll(page);
    await dots(page, "Entrega", long).click(); // 502: Editar e Excluir ficam no menu de 3 pontinhos
    for (const loc of [
      dots(page, "Entrega", long),
      page.getByRole("menuitem", { name: "Editar", exact: true }),
      page.getByRole("menuitem", { name: "Excluir", exact: true }),
    ]) {
      const name = (await loc.getAttribute("aria-label")) ?? (await loc.textContent());
      const box = await loc.boundingBox();
      expect(box, `${name} sem caixa`).not.toBeNull();
      if (!box) return;
      expect(box.x + box.width, `${name} passou da borda`).toBeLessThanOrEqual(390);
    }

    await page.getByRole("menuitem", { name: "Excluir", exact: true }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await noHorizontalScroll(page);
    await dialog.getByRole("button", { name: "Cancelar" }).click();

    await page.goto("/#lixeira");
    await expect(page.getByRole("button", { name: `Restaurar ${trashed}` })).toBeInViewport();
    await noHorizontalScroll(page);
    await page.screenshot({ path: ".tmp/tester-101/m2/lixeira-390.png", fullPage: true });
  });
});
