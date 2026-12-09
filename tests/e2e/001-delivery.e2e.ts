// Ticket 001 · Testes de aceitação na costura da Tela (Playwright + Edge contra `npm run dev`).
// O servidor de dev usa uma pasta de dados temporária (ver playwright.config.ts).
// Os testes não dependem de ordem: cada um usa títulos únicos e compara contagens antes e depois.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); // AAAA-MM-DD
const year = Number(today.slice(0, 4));

const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

async function apiCount(request: APIRequestContext): Promise<number> {
  const res = await request.get("/api/deliveries");
  expect(res.status()).toBe(200);
  return (await res.json()).length;
}

const drawerTitle = (page: Page) => page.getByLabel("O que você entregou?");
const drawerDate = (page: Page) => page.getByLabel("Quando?");
const saveButton = (page: Page) => page.getByRole("button", { name: "Salvar Entrega" });
const deliveriesList = (page: Page) => page.getByRole("list", { name: "Entregas" });
const counter = (page: Page, name: RegExp) => page.getByRole("group", { name });
// Número isolado (não casa com pedaços do ano, como o "2" de "2026").
const exactNumber = (n: number) => new RegExp(`(^|\\D)${n}(\\D|$)`);
const anyCount = /(^|\D)\d{1,3}(\D|$)/;

async function openDrawer(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "+ Registrar" }).click();
  await expect(drawerTitle(page)).toBeVisible();
}

test.describe("001 · Tela", () => {
  test('Critério 1 · Dado o Painel aberto, quando clico "+ Registrar", escrevo um título e salvo com a data de hoje, então vejo o aviso e a Entrega na lista', async ({
    page,
  }) => {
    const title = unique("Deploy do serviço de pagamentos");

    await openDrawer(page);
    await expect(drawerTitle(page)).toBeFocused();
    await expect(drawerDate(page)).toHaveValue(today);

    await drawerTitle(page).fill(title);
    await saveButton(page).click();

    await expect(page.getByRole("status").filter({ hasText: `Entrega “${title}” salva` })).toBeVisible();

    await page.goto("/#entregas");
    await expect(deliveriesList(page).getByRole("listitem").filter({ hasText: title })).toBeVisible();

    // Recarregar a página não perde a Entrega.
    await page.reload();
    await expect(deliveriesList(page).getByRole("listitem").filter({ hasText: title })).toBeVisible();
  });

  test("Critério 1 · Ctrl+Enter também salva", async ({ page }) => {
    const title = unique("Salvo pelo teclado");

    await openDrawer(page);
    await drawerTitle(page).fill(title);
    await drawerTitle(page).press("Control+Enter");

    await expect(page.getByRole("status").filter({ hasText: `Entrega “${title}” salva` })).toBeVisible();
  });

  for (const [caso, typed] of [
    ["vazio", ""],
    ["só com espaços", "   "],
  ] as const) {
    test(`Critério 2 · Dado a gaveta aberta, quando salvo com título ${caso}, então vejo a mensagem e nada é gravado`, async ({
      page,
      request,
    }) => {
      const before = await apiCount(request);

      await openDrawer(page);
      await drawerTitle(page).fill(typed);
      await saveButton(page).click();

      await expect(page.getByText("Escreva um título para a Entrega.")).toBeVisible();
      await expect(drawerTitle(page)).toBeVisible(); // a gaveta continua aberta
      await expect(page.getByRole("status").filter({ hasText: "salva" })).toHaveCount(0);
      expect(await apiCount(request)).toBe(before);
    });
  }

  test(`Critério 4 · O Painel de ${year} mostra o contador de Entregas real e "—" nos outros 3`, async ({
    page,
    request,
  }) => {
    const dash = await request.get(`/api/dashboard?year=${year}`);
    expect(dash.status()).toBe(200);
    const before: number = (await dash.json()).counters.deliveries;

    await page.goto("/");
    const deliveries = counter(page, new RegExp(`Entregas registradas em ${year}`));
    await expect(deliveries).toContainText(exactNumber(before));

    // Os outros 3 contadores não têm dado no M0: mostram "—", nunca um número inventado.
    for (const name of [
      /Progresso do PDI/,
      new RegExp(`Feedbacks em ${year}`),
      new RegExp(`Cursos concluídos em ${year}`),
    ]) {
      await expect(counter(page, name)).toContainText("—");
      await expect(counter(page, name)).not.toContainText(anyCount);
    }

    // Registrar uma Entrega de hoje aumenta o contador em 1.
    await page.getByRole("button", { name: "+ Registrar" }).click();
    await drawerTitle(page).fill(unique("Conta no Painel"));
    await saveButton(page).click();
    await expect(page.getByRole("status").filter({ hasText: "salva" })).toBeVisible();

    await page.goto("/");
    await expect(deliveries).toContainText(exactNumber(before + 1));
  });
});
