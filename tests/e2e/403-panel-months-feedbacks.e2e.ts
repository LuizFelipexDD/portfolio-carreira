// Ticket 403 · Painel: "Seu ano, mês a mês" e "Feedbacks recentes" (Fullstack).
// Banco compartilhado entre os testes: cada um usa textos únicos e não depende de contagem absoluta,
// exceto onde a resposta do Painel é trocada de propósito (page.route).
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const year = Number(today.slice(0, 4));
const month = Number(today.slice(5, 7));
const SHORT = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const unique = (label: string) => `${label} ${Math.random().toString(36).slice(2, 8)}`;

async function post(request: APIRequestContext, baseURL: string, path: string, data: unknown) {
  const res = await request.post(path, { data, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number };
}
const months = (page: Page) => page.locator(".months > button");
const monthButton = (page: Page, m: number) => months(page).nth(m - 1);
const detail = (page: Page) => page.locator(".detail");

async function openPanel(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Seu ano, mês a mês" })).toBeVisible();
  await expect(months(page)).toHaveCount(12);
}

test.describe("403 · Painel mês a mês e Feedbacks recentes", () => {
  test("Critérios 1 e 2 · 12 blocos do ano atual, mês atual marcado e contagem por tipo", async ({ page }) => {
    await openPanel(page);
    await expect(page.getByRole("group", { name: "Ano" }).locator("strong")).toHaveText(String(year));
    for (let m = 1; m <= 12; m++) {
      await expect(monthButton(page, m).locator(".mn")).toHaveText(SHORT[m - 1] ?? "", { ignoreCase: true });
      await expect(monthButton(page, m).locator(".tot")).toHaveText(/^\d+ registros?$/);
      await expect(monthButton(page, m).locator(".bd")).toHaveText(
        /^\d+ entregas? · \d+ feedbacks?\d+ cursos?$/, // 702: sem Resultados
      );
    }
    await expect(monthButton(page, month)).toHaveClass(/\bnow\b/);
    await expect(page.locator(".months > button.now")).toHaveCount(1);
  });

  test("Critérios 2 e 5 · Curso em andamento não conta, Curso concluído conta pela data de conclusão", async ({
    page,
    request,
    baseURL,
  }) => {
    const past = year - 1;
    const base = baseURL ?? "";
    const read = async () =>
      (
        (await (await request.get(`/api/dashboard?year=${past}`)).json()) as {
          months: { courses: number; total: number; items: { text: string }[] }[];
        }
      ).months[2];
    const before = await read();
    const done = unique("Curso concluído 403");
    await post(request, base, "/api/courses", { name: done, status: "completed", completedOn: `${past}-03-10` });
    await post(request, base, "/api/courses", { name: unique("Curso em andamento 403"), status: "in_progress" });
    const after = await read();
    expect(after?.courses).toBe((before?.courses ?? 0) + 1);
    expect(after?.items.some((i) => i.text === done)).toBe(true);

    await openPanel(page);
    await page.getByRole("button", { name: "Ano anterior" }).click();
    await expect(page.getByRole("group", { name: "Ano" }).locator("strong")).toHaveText(String(past));
    await expect(page.locator(".months > button.now")).toHaveCount(0);
    await monthButton(page, 3).click();
    await expect(detail(page).getByRole("listitem").filter({ hasText: done })).toContainText("Curso");
    await expect(detail(page).getByRole("listitem").filter({ hasText: done })).toContainText(`10/03/${past}`);
  });

  test("Critério 3 · mês vazio mostra 0 registros com borda tracejada", async ({ page }) => {
    await page.route("**/api/dashboard**", async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      body.months = body.months.map((m: Record<string, unknown>) => ({
        ...m,
        total: 0,
        deliveries: 0,
        feedbacks: 0,
        courses: 0,
        items: [],
      }));
      await route.fulfill({ response: res, json: body });
    });
    await openPanel(page);
    const first = monthButton(page, 1);
    await expect(first.locator(".tot")).toHaveText("0 registros");
    await expect(first).toHaveClass(/\bempty\b/);
    await expect(first).toHaveCSS("border-top-style", "dashed");
    await expect(first).toHaveCSS("border-top-color", "rgb(205, 191, 169)");
    await first.click();
    await expect(detail(page)).toContainText("Nada registrado neste mês.");
  });

  test("Critério 4 · clicar abre o mês, clicar de novo fecha, outro mês troca; aria-pressed acompanha", async ({
    page,
    request,
    baseURL,
  }) => {
    const older = unique("Entrega antiga 403");
    const newer = unique("Entrega nova 403");
    await post(request, baseURL ?? "", "/api/deliveries", { date: `${year}-02-03`, title: older });
    await post(request, baseURL ?? "", "/api/deliveries", { date: `${year}-02-20`, title: newer });
    await openPanel(page);
    const feb = monthButton(page, 2);
    await expect(detail(page)).toContainText("Clique em um mês para ver o que aconteceu nele.");
    await feb.click();
    await expect(feb).toHaveAttribute("aria-pressed", "true");
    await expect(detail(page).locator("strong")).toHaveText(`Fevereiro de ${year}`);
    const items = detail(page).getByRole("listitem");
    const texts = await items.allTextContents();
    const iNew = texts.findIndex((t) => t.includes(newer));
    const iOld = texts.findIndex((t) => t.includes(older));
    expect(iNew).toBeGreaterThanOrEqual(0);
    expect(iNew).toBeLessThan(iOld);
    await expect(items.filter({ hasText: newer })).toContainText("Entrega");
    await expect(items.filter({ hasText: newer })).toContainText(`20/02/${year}`);

    await feb.click();
    await expect(feb).toHaveAttribute("aria-pressed", "false");
    await expect(detail(page)).toContainText("Clique em um mês para ver o que aconteceu nele.");

    await feb.click();
    await monthButton(page, 5).click();
    await expect(feb).toHaveAttribute("aria-pressed", "false");
    await expect(monthButton(page, 5)).toHaveAttribute("aria-pressed", "true");
    await expect(detail(page).locator("strong")).toHaveText(`Maio de ${year}`);
  });

  test("Critério 5 · item na Lixeira sai do mês", async ({ page, request, baseURL }) => {
    const title = unique("Entrega para a Lixeira 403");
    const d = await post(request, baseURL ?? "", "/api/deliveries", { date: `${year}-04-07`, title });
    const del = await request.delete(`/api/deliveries/${d.id}`, { data: {}, headers: { origin: baseURL ?? "" } });
    expect(del.ok(), await del.text()).toBe(true);
    await openPanel(page);
    await monthButton(page, 4).click();
    await expect(detail(page).locator("strong")).toHaveText(`Abril de ${year}`);
    await expect(detail(page).getByText(title)).toHaveCount(0);
  });

  test("Critério 6 · Entrega nova pela gaveta aparece no mês aberto sem recarregar", async ({ page }) => {
    const title = unique("Entrega pela gaveta 403");
    await openPanel(page);
    const current = monthButton(page, month);
    const before = Number((await current.locator(".tot b").textContent()) ?? "0");
    await current.click();
    await page.getByRole("button", { name: "Novo registro", exact: true }).click();
    await page.getByLabel("O que você entregou?").fill(title);
    await page.getByRole("button", { name: "Salvar Entrega" }).click();
    await expect(page.getByRole("status").filter({ hasText: `Entrega “${title}” salva` })).toBeVisible();
    await expect(detail(page).getByRole("listitem").filter({ hasText: title })).toBeVisible();
    const after = Number((await current.locator(".tot b").textContent()) ?? "0");
    expect(after).toBeGreaterThan(before);
  });

  test("Critério 7 · Feedbacks recentes: 5 mais novos, etiqueta, quem deu, data e link", async ({
    page,
    request,
    baseURL,
  }) => {
    // Datas no futuro distante: ficam no topo da lista dos 5 mais novos.
    const said = unique("Mandou muito bem na apresentação do trimestre 403");
    await post(request, baseURL ?? "", "/api/feedbacks", {
      date: "2999-12-30",
      type: "improvement",
      giver: "Ana (gestora)",
      said,
    });
    // Mais 6 logo antes: só 5 aparecem, e o mais velho deles fica de fora.
    const extra: string[] = [];
    for (let d = 20; d <= 25; d++) {
      const text = unique(`Feedback extra ${d}`);
      extra.push(text);
      await post(request, baseURL ?? "", "/api/feedbacks", { date: `2999-12-${d}`, type: "praise", said: text });
    }
    await openPanel(page);
    const aside = page.getByRole("complementary", { name: "Lateral do Painel" });
    await expect(aside.locator("section.recent-fb")).not.toContainText(extra[0] ?? "");
    await expect(aside.locator("section.recent-fb")).toContainText(extra[5] ?? "");
    const section = aside.locator("section.recent-fb");
    await expect(section.getByRole("heading", { level: 2, name: "Feedbacks recentes" })).toBeVisible();
    const items = section.getByRole("list", { name: "Feedbacks recentes" }).getByRole("listitem");
    await expect(items).toHaveCount(5);
    const mine = items.filter({ hasText: said });
    await expect(mine).toContainText("Ponto de melhoria");
    await expect(mine).toContainText("de Ana (gestora)");
    await expect(mine).toContainText("30/12/2999");
    await expect(section.getByRole("link", { name: "Ver todos os Feedbacks →" })).toHaveAttribute("href", "#feedbacks");
    // Fica acima do checklist.
    const fbBox = await section.boundingBox();
    const todoBox = await aside.getByRole("heading", { name: "O que fazer" }).boundingBox();
    expect((fbBox?.y ?? 0) < (todoBox?.y ?? 0)).toBe(true);
  });

  test("Critério 7 · sem Feedback: 'Nenhum Feedback ainda.'", async ({ page }) => {
    await page.route("**/api/dashboard**", async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      body.recentFeedbacks = [];
      await route.fulfill({ response: res, json: body });
    });
    await openPanel(page);
    await expect(page.locator("section.recent-fb")).toContainText("Nenhum Feedback ainda.");
  });

  test("Critério 8 · se a API falha ao recarregar, os meses ficam e aparece o aviso", async ({ page }) => {
    await openPanel(page);
    const before = await months(page).allTextContents();
    await page.route("**/api/dashboard**", (route) => route.abort());
    await page.getByRole("button", { name: "Ano anterior" }).click();
    await expect(page.locator(".months-warn")).toHaveText(
      "Não foi possível atualizar os meses. O que está na tela pode estar desatualizado.",
    );
    expect(await months(page).allTextContents()).toEqual(before);
    await expect(page.getByRole("group", { name: "Ano" }).locator("strong")).toHaveText(String(year));
  });

  test("Critério 9 · 390 px: 3 colunas, sem rolagem lateral, alvos de 44 px, lateral abaixo", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openPanel(page);
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(scroll).toBeLessThanOrEqual(0);
    const b1 = await monthButton(page, 1).boundingBox();
    const b3 = await monthButton(page, 3).boundingBox();
    const b4 = await monthButton(page, 4).boundingBox();
    expect(b1?.y).toBe(b3?.y);
    expect((b4?.y ?? 0) > (b1?.y ?? 0)).toBe(true);
    for (const name of ["Ano anterior", "Próximo ano"]) {
      const box = await page.getByRole("button", { name }).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    }
    expect((b1?.height ?? 0) >= 44).toBe(true);
    const aside = await page.getByRole("complementary", { name: "Lateral do Painel" }).boundingBox();
    const last = await monthButton(page, 12).boundingBox();
    expect((aside?.y ?? 0) > (last?.y ?? 0)).toBe(true);
  });
});
