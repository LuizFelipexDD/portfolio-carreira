// Ticket 101 · Testes de aceitação na costura da Tela (Playwright + Edge contra `npm run dev`, na E2E_PORT da delegação).
// Rótulos do protótipo C (docs/design/prototypes/C/index.html): "Editar Entrega <título>", "Apagar Entrega <título>",
// a confirmação (alertdialog) com Cancelar e Apagar, a tela #lixeira com "Apagada em dd/mm/aaaa" e "Restaurar <título>".
// As Entregas entram pela API; cada teste usa títulos únicos e compara contagens antes e depois.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); // AAAA-MM-DD
const year = Number(today.slice(0, 4));
const todayBr = `${today.slice(8, 10)}/${today.slice(5, 7)}/${today.slice(0, 4)}`;

const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const exactNumber = (n: number) => new RegExp(`(^|\\D)${n}(\\D|$)`);

type Delivery = { id: number; date: string; title: string };

async function createViaApi(request: APIRequestContext, baseURL: string, title: string, date = today) {
  const res = await request.post("/api/deliveries", { data: { date, title }, headers: { origin: baseURL } });
  expect(res.status()).toBe(201);
  return (await res.json()) as Delivery;
}

async function apiDeliveries(request: APIRequestContext): Promise<Delivery[]> {
  const res = await request.get("/api/deliveries");
  expect(res.status()).toBe(200);
  return res.json();
}

async function apiCount(request: APIRequestContext): Promise<number> {
  const res = await request.get(`/api/dashboard?year=${year}`);
  expect(res.status()).toBe(200);
  return (await res.json()).counters.deliveries;
}

const panelCounter = (page: Page) => page.getByRole("group", { name: new RegExp(`Entregas registradas em ${year}`) });
const confirmDialog = (page: Page) => page.getByRole("alertdialog");

async function openDeliveries(page: Page) {
  await page.goto("/#entregas");
  await expect(page.getByRole("heading", { level: 1, name: "Entregas" })).toBeVisible();
}

async function openTrash(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Lixeira" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lixeira" })).toBeVisible();
}

async function deleteFromList(page: Page, title: string) {
  await openDeliveries(page);
  await page.getByRole("button", { name: `Apagar Entrega ${title}` }).click();
  await expect(confirmDialog(page)).toContainText(title);
  await expect(confirmDialog(page)).toContainText("Lixeira por 30 dias");
}

test.describe("101 · Tela", () => {
  test("Critério 1 · Dada uma Entrega, quando edito título e data e salvo, então a lista e o contador mostram o valor novo", async ({
    page,
    request,
    baseURL,
  }) => {
    const oldTitle = unique("Título errado");
    const newTitle = unique("Deploy corrigido");
    await createViaApi(request, baseURL ?? "", oldTitle, `${year - 1}-06-15`);
    const before = await apiCount(request);

    await openDeliveries(page);
    await page.getByRole("button", { name: `Editar Entrega ${oldTitle}` }).click();
    const titleField = page.getByLabel("O que você entregou?");
    await expect(titleField).toHaveValue(oldTitle);
    await expect(page.getByLabel("Quando?")).toHaveValue(`${year - 1}-06-15`);

    await titleField.fill(newTitle);
    await page.getByLabel("Quando?").fill(today);
    await page.getByRole("button", { name: "Salvar alterações" }).click();

    await openDeliveries(page);
    await expect(page.getByText(newTitle)).toBeVisible();
    await expect(page.getByText(oldTitle)).toHaveCount(0);
    await page.goto("/");
    await expect(panelCounter(page)).toContainText(exactNumber(before + 1));
  });

  test("Critério 2 · Quando edito e deixo o título vazio, então vejo o mesmo aviso do registro e nada muda", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Não pode ficar vazio");
    const d = await createViaApi(request, baseURL ?? "", title);

    await openDeliveries(page);
    await page.getByRole("button", { name: `Editar Entrega ${title}` }).click();
    await page.getByLabel("O que você entregou?").fill("");
    await page.getByRole("button", { name: "Salvar alterações" }).click();

    await expect(page.getByText("Escreva um título para a Entrega.")).toBeVisible();
    expect((await apiDeliveries(request)).find((x) => x.id === d.id)).toMatchObject({ title, date: today });
  });

  test("Critério 3 · Quando apago e confirmo, então a Entrega some da lista e do contador e aparece na Lixeira com a data de hoje", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Vai para a Lixeira");
    await createViaApi(request, baseURL ?? "", title);
    const before = await apiCount(request);

    await deleteFromList(page, title);
    await confirmDialog(page).getByRole("button", { name: "Apagar" }).click();

    await expect(page.getByRole("button", { name: `Apagar Entrega ${title}` })).toHaveCount(0);
    await page.goto("/");
    await expect(panelCounter(page)).toContainText(exactNumber(before - 1));
    await openTrash(page);
    const row = page.locator("article, li").filter({ hasText: title });
    await expect(row).toContainText(`Apagada em ${todayBr}`);
  });

  test("Critério 4 · Quando cancelo a confirmação, então nada muda", async ({ page, request, baseURL }) => {
    const title = unique("Fica onde está");
    await createViaApi(request, baseURL ?? "", title);
    const before = await apiCount(request);

    await deleteFromList(page, title);
    await confirmDialog(page).getByRole("button", { name: "Cancelar" }).click();

    await expect(confirmDialog(page)).toBeHidden();
    await expect(page.getByRole("button", { name: `Apagar Entrega ${title}` })).toBeVisible();
    expect(await apiCount(request)).toBe(before);
    expect((await apiDeliveries(request)).some((x) => x.title === title)).toBe(true);
  });

  test("Critério 5 · Quando restauro um item da Lixeira, então a Entrega volta para a lista e o contador, igual estava", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Volta igual");
    const d = await createViaApi(request, baseURL ?? "", title);
    const before = await apiCount(request);
    await deleteFromList(page, title);
    await confirmDialog(page).getByRole("button", { name: "Apagar" }).click();
    await expect(page.getByRole("button", { name: `Apagar Entrega ${title}` })).toHaveCount(0);

    await openTrash(page);
    await page.getByRole("button", { name: `Restaurar ${title}` }).click();

    await expect(page.getByRole("button", { name: `Restaurar ${title}` })).toHaveCount(0);
    await openDeliveries(page);
    await expect(page.getByRole("button", { name: `Editar Entrega ${title}` })).toBeVisible();
    expect((await apiDeliveries(request)).find((x) => x.id === d.id)).toMatchObject({ title, date: d.date });
    await page.goto("/");
    await expect(panelCounter(page)).toContainText(exactNumber(before));
  });
});
