// Ticket 103 · PDI no Painel: contador com seletor e checklist "O que fazer" (Playwright + Edge).
// Cada teste zera o PDI pela API antes, então não depende da ordem dos outros arquivos.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const TZ = "America/Sao_Paulo";
const dayIn = (offsetDays: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + offsetDays * 86_400_000));
const brDate = (iso: string) => iso.split("-").reverse().join("/");
const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
type Term = "short" | "medium" | "long";

async function resetPdi(request: APIRequestContext, baseURL: string) {
  const res = await request.get("/api/pdi");
  expect(res.status()).toBe(200);
  const { blocks } = (await res.json()) as { blocks: { actions: { id: number }[] }[] };
  for (const a of blocks.flatMap((b) => b.actions)) {
    const del = await request.delete(`/api/pdi/actions/${a.id}`, { data: {}, headers: { origin: baseURL } });
    expect(del.ok()).toBe(true);
  }
}

async function create(
  request: APIRequestContext,
  baseURL: string,
  term: Term,
  title: string,
  dueDate: string,
  status?: "doing" | "done",
) {
  const res = await request.post("/api/pdi/actions", { data: { term, title, dueDate }, headers: { origin: baseURL } });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: number };
  if (status) {
    const put = await request.put(`/api/pdi/actions/${id}`, { data: { status }, headers: { origin: baseURL } });
    expect(put.ok()).toBe(true);
  }
  return id;
}

const pdiCounter = (page: Page) => page.getByRole("group", { name: /Progresso do PDI/ });
const todoList = (page: Page) => page.getByRole("list", { name: "Ações do PDI a fazer" });
const todoSection = (page: Page) => page.getByRole("region", { name: "O que fazer" });

test.describe("103 · PDI no Painel", () => {
  test("Critério 1 · 1 de 4 Ações do curto prazo Feita mostra 25% e a legenda do curto prazo", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    await create(request, baseURL ?? "", "short", unique("Feita"), dayIn(10), "done");
    for (const n of [1, 2, 3]) await create(request, baseURL ?? "", "short", unique(`Curto ${n}`), dayIn(20 + n));
    await create(request, baseURL ?? "", "medium", unique("Médio"), dayIn(200), "done");
    await page.goto("/");

    const kpi = pdiCounter(page);
    await expect(kpi).toContainText("25%");
    await expect(kpi).toContainText("1 de 4 ações");
    await expect(kpi.getByText("Progresso do PDI · curto prazo")).toBeVisible();
    await expect(kpi.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");
    await expect(kpi.getByRole("button", { name: "Curto prazo" })).toHaveAttribute("aria-pressed", "true");
  });

  test("Critério 2 · Médio ou Longo mostram só o bloco escolhido; bloco sem Ações mostra — e o convite", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    await create(request, baseURL ?? "", "short", unique("Curto"), dayIn(10));
    await create(request, baseURL ?? "", "medium", unique("Médio feita"), dayIn(200), "done");
    await create(request, baseURL ?? "", "medium", unique("Médio"), dayIn(210));
    await page.goto("/");
    const kpi = pdiCounter(page);
    await expect(kpi).toContainText("0%");

    await kpi.getByRole("button", { name: "Médio prazo" }).click();
    await expect(kpi.getByRole("button", { name: "Médio prazo" })).toHaveAttribute("aria-pressed", "true");
    await expect(kpi).toContainText("50%");
    await expect(kpi).toContainText("1 de 2 ações");
    await expect(kpi.getByText("Progresso do PDI · médio prazo")).toBeVisible();

    await kpi.getByRole("button", { name: "Longo prazo" }).click();
    await expect(kpi).toContainText("—");
    await expect(kpi.getByRole("progressbar")).toHaveCount(0);
    await expect(kpi).not.toContainText("%");
    await expect(kpi.getByRole("link", { name: "Nenhuma Ação neste prazo · Abrir o PDI →" })).toBeVisible();
    await expect(kpi.getByRole("button", { name: "Curto prazo" })).toBeVisible();

    await kpi.getByRole("link", { name: /Abrir o PDI/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Seu PDI" })).toBeVisible();
  });

  test("Critério 3 · O checklist mostra até 6 Ações não feitas, do prazo mais perto ao mais longe, e destaca as atrasadas", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    const late = unique("Atrasada");
    await create(request, baseURL ?? "", "long", unique("Mais longe"), dayIn(600));
    await create(request, baseURL ?? "", "short", unique("Já feita"), dayIn(-10), "done");
    const titles: string[] = [];
    for (const n of [5, 4, 3, 2, 1]) {
      const title = unique(`Daqui ${n}`);
      titles[n] = title;
      await create(
        request,
        baseURL ?? "",
        n > 3 ? "medium" : "short",
        title,
        dayIn(n * 7),
        n === 2 ? "doing" : undefined,
      );
    }
    await create(request, baseURL ?? "", "short", late, dayIn(-3));
    await page.goto("/");

    const items = todoList(page).getByRole("listitem");
    await expect(items).toHaveCount(6);
    await expect(items.nth(0)).toContainText(late);
    await expect(items.nth(0)).toContainText("Atrasada");
    await expect(items.nth(0)).toContainText(`Curto prazo · até ${brDate(dayIn(-3))}`);
    for (const n of [1, 2, 3, 4, 5]) await expect(items.nth(n)).toContainText(titles[n] ?? "");
    await expect(items.nth(4)).toContainText(`Médio prazo · até ${brDate(dayIn(28))}`);
    await expect(items.nth(1)).not.toContainText("Atrasada");
    await expect(todoList(page)).not.toContainText("Mais longe");
    await expect(todoList(page)).not.toContainText("Já feita");
    await expect(todoSection(page).getByText("Mostrando 6 de 7 Ações pendentes.")).toBeVisible();
    await expect(todoSection(page).getByRole("link", { name: "Abrir o PDI →" })).toBeVisible();

    // A atrasada tem a meta na cor de erro (--err), diferente da meta comum.
    const color = (i: number) =>
      items
        .nth(i)
        .locator(".meta")
        .evaluate((el) => getComputedStyle(el).color);
    expect(await color(0)).not.toBe(await color(1));
  });

  test("Critério 4 · Marcar no checklist tira a Ação da lista, sobe a barra na hora e a tela PDI mostra Feita", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    const first = unique("Primeira");
    const second = unique("Segunda");
    await create(request, baseURL ?? "", "short", first, dayIn(5));
    await create(request, baseURL ?? "", "short", second, dayIn(9));
    await page.goto("/");
    const kpi = pdiCounter(page);
    await expect(kpi).toContainText("0%");

    await todoList(page)
      .getByRole("checkbox", { name: new RegExp(first) })
      .check();
    await expect(page.getByText(`Ação “${first}” marcada como Feita.`)).toBeVisible();
    await expect(todoList(page)).not.toContainText(first);
    await expect(kpi).toContainText("50%");
    await expect(kpi.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
    // O foco vai para a caixa que ficou no lugar da marcada.
    await expect(todoList(page).getByRole("checkbox", { name: new RegExp(second) })).toBeFocused();

    await page.getByRole("link", { name: "PDI", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Seu PDI" })).toBeVisible();
    await expect(
      page.getByRole("group", { name: `Situação de ${first}` }).getByRole("button", { name: "Feita" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("Critério 5 · Sem nenhuma Ação, o checklist convida a abrir o PDI", async ({ page, request, baseURL }) => {
    await resetPdi(request, baseURL ?? "");
    await page.goto("/");
    const section = todoSection(page);
    await expect(section.getByText("Seu PDI ainda não tem Ações. Abra o PDI e escreva a primeira.")).toBeVisible();
    await expect(todoList(page)).toHaveCount(0);
    await section.getByRole("link", { name: "Abrir o PDI →" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Seu PDI" })).toBeVisible();
  });

  test("Teclado · Tab chega no seletor e Espaço marca a Ação, com o foco na próxima caixa ou no título", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    const only = unique("Única");
    await create(request, baseURL ?? "", "medium", only, dayIn(100));
    await page.goto("/");
    const kpi = pdiCounter(page);

    await kpi.getByRole("button", { name: "Curto prazo" }).focus();
    await page.keyboard.press("Tab");
    await expect(kpi.getByRole("button", { name: "Médio prazo" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(kpi.getByRole("button", { name: "Médio prazo" })).toHaveAttribute("aria-pressed", "true");
    await expect(kpi).toContainText("0%");

    await todoList(page)
      .getByRole("checkbox", { name: new RegExp(only) })
      .focus();
    await page.keyboard.press("Space");
    await expect(page.getByText(`Ação “${only}” marcada como Feita.`)).toBeVisible();
    await expect(todoSection(page).getByText("Nenhuma Ação pendente. Tudo em dia.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "O que fazer" })).toBeFocused();
    await expect(kpi).toContainText("100%");
  });

  test("Celular · em 390 px o Painel não rola para o lado e o seletor tem alvo de 32 px", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    await create(
      request,
      baseURL ?? "",
      "short",
      `${unique("Um título bem comprido de Ação do PDI")} ${"x".repeat(60)}`,
      dayIn(-2),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(todoList(page).getByRole("listitem")).toHaveCount(1);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const box = await pdiCounter(page).getByRole("button", { name: "Longo prazo" }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(32);
    const chk = await todoList(page).getByRole("checkbox").boundingBox();
    expect(chk?.width ?? 0).toBeGreaterThanOrEqual(22);
  });
});
