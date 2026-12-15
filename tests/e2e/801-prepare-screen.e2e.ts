// 801 · Tela "Preparar 1:1" (docs/design/M8.md §1 a §3 e §5): período padrão, troca de período, Entregas e
// Feedbacks (Elogios e Pontos de melhoria), grupos vazios, Lixeira, só leitura, falha ao recarregar e 360 px.
// O banco do teste é compartilhado: nomes únicos; os períodos exatos usam datas de 1998 e 1999 (ninguém mais usa).
import { type APIRequestContext, expect, type Locator, type Page, test } from "@playwright/test";

const SHOTS = ".tmp/fullstack-801";
const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const yesterday = (() => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
})();
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

async function post(request: APIRequestContext, baseURL: string, path: string, data: Record<string, unknown>) {
  const res = await request.post(path, { data, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number };
}
async function trash(request: APIRequestContext, baseURL: string, path: string) {
  const res = await request.delete(path, { data: {}, headers: { origin: baseURL } });
  expect(res.ok(), await res.text()).toBe(true);
}

const group = (page: Page, name: string) =>
  page
    .locator("section.prep-group")
    .filter({ has: page.getByRole("heading", { name: new RegExp(`^${name} · \\d+$`) }) });
const items = (g: Locator) => g.locator(".prep-list > li");
const periodButton = (page: Page, name: string) =>
  page.getByRole("group", { name: "Período" }).getByRole("button", { name, exact: true });
const phrase = (page: Page) => page.locator(".prep-phrase");

/** A contagem do h2 vem do core e bate com os itens mostrados. */
async function countMatches(g: Locator) {
  const heading = (await g.getByRole("heading").textContent()) ?? "";
  const n = Number(heading.split("·")[1]?.trim());
  await expect(items(g)).toHaveCount(n);
  return n;
}

test.describe("801 · Preparar 1:1", () => {
  // Critério 8 em todos os testes: a tela só faz GET, também ao trocar o período, errar a data, falhar e tentar de novo.
  let writes: string[] = [];
  test.beforeEach(({ page }) => {
    writes = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/") && r.method() !== "GET") writes.push(`${r.method()} ${r.url()}`);
    });
  });
  test.afterEach(() => {
    expect(writes, "a tela Preparar 1:1 não grava nada").toEqual([]);
  });

  test("Critérios 1, 4 a 8 · padrão desde a última Avaliação, Entregas, Elogios e Pontos de melhoria, sem Lixeira e sem gravar", async ({
    page,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    const cycle = unique("Ciclo 801");
    // "Até" ontem: é o maior "Até" antes de hoje, então o período padrão é só hoje.
    await post(request, base, "/api/appraisals", { cycle, periodStart: yesterday, periodEnd: yesterday });
    const withResult = unique("Migração 801");
    await post(request, base, "/api/deliveries", {
      date: today,
      title: withResult,
      result: "reduzi o tempo de deploy pela metade",
      resultMetric: "40%\n2 h por deploy",
    });
    const noResult = unique("Sem resultado 801");
    await post(request, base, "/api/deliveries", { date: today, title: noResult });
    const praise = unique("Apresentação 801");
    await post(request, base, "/api/feedbacks", {
      date: today,
      type: "praise",
      title: praise,
      context: "one_on_one",
      giver: "Tschumi",
      said: "Ótima clareza nos números.",
    });
    const improvement = unique("Prazo 801");
    await post(request, base, "/api/feedbacks", {
      date: today,
      type: "improvement",
      title: improvement,
      said: "Avise antes quando o prazo mudar.",
    });
    const gone = unique("Na Lixeira 801");
    const goneDelivery = await post(request, base, "/api/deliveries", { date: today, title: gone });
    await trash(request, base, `/api/deliveries/${goneDelivery.id}`);
    const goneFeedback = await post(request, base, "/api/feedbacks", {
      date: today,
      type: "praise",
      title: `${gone} fb`,
      said: "apagado",
    });
    await trash(request, base, `/api/feedbacks/${goneFeedback.id}`);

    await page.goto("/#painel");
    await page.getByRole("link", { name: "Preparar 1:1", exact: true }).click();
    await expect(page).toHaveURL(/#preparar$/);
    await expect(page.getByRole("heading", { level: 1, name: "Preparar 1:1" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Preparar 1:1", exact: true })).toHaveAttribute("aria-current", "page");

    // Critério 1: período padrão, dito em palavras.
    await expect(periodButton(page, "Desde a última Avaliação")).toHaveAttribute("aria-pressed", "true");
    await expect(phrase(page)).toHaveText(new RegExp(`^De .+, desde a Avaliação ${cycle}\\.$`));

    // Critério 4: Entregas com Resultado, números em pílulas, e a sem Resultado também.
    const deliveries = group(page, "Entregas");
    await countMatches(deliveries);
    const rich = items(deliveries).filter({ hasText: withResult });
    await expect(rich.getByText("Resultado: reduzi o tempo de deploy pela metade")).toBeVisible();
    await expect(rich.locator(".metric")).toHaveText(["40%", "2 h por deploy"]);
    await expect(rich.locator("time")).toHaveText(`${today.slice(8, 10)}/${today.slice(5, 7)}`);
    await expect(items(deliveries).filter({ hasText: noResult }).getByText("Sem Resultado escrito.")).toBeVisible();

    // Critério 5: Elogio e Ponto de melhoria nos grupos certos; título, conversa logo abaixo, data e o dito.
    const praises = group(page, "Elogios");
    const improvements = group(page, "Pontos de melhoria");
    await countMatches(praises);
    await countMatches(improvements);
    const p = items(praises).filter({ hasText: praise });
    await expect(p).toHaveCount(1);
    await expect(items(improvements).filter({ hasText: praise })).toHaveCount(0);
    await expect(items(improvements).filter({ hasText: improvement })).toHaveCount(1);
    const order = await p.locator(":scope > *").allInnerTexts();
    expect(order).toEqual([praise, "1:1 com Tschumi", ddmmyyyy(today), "“Ótima clareza nos números.”"]);
    const titleBox = await p.getByText(praise, { exact: true }).boundingBox();
    const lineBox = await p.getByText("1:1 com Tschumi", { exact: true }).boundingBox();
    expect(lineBox && titleBox && lineBox.y >= titleBox.y + titleBox.height - 1).toBe(true);
    expect(Math.abs((lineBox?.x ?? 0) - (titleBox?.x ?? 0))).toBeLessThanOrEqual(2);
    // Sem etiqueta de tipo: o grupo já diz qual é.
    await expect(p.getByText("Elogio", { exact: true })).toHaveCount(0);

    // Critério 7: nada da Lixeira. (Critério 8, nenhuma gravação: no afterEach.)
    await expect(page.getByText(gone)).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/default-1280.png`, fullPage: true });
  });

  test("Critérios 3 e 6 · 'Datas' pelo teclado, lista muda na hora, aviso ao leitor de tela, grupo vazio e data invertida", async ({
    page,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    const delivery = unique("Entrega 1999");
    await post(request, base, "/api/deliveries", { date: "1999-03-10", title: delivery });
    const praise = unique("Elogio 1999");
    await post(request, base, "/api/feedbacks", { date: "1999-03-12", type: "praise", title: praise, said: "Bom." });

    await page.goto("/#preparar");
    await expect(phrase(page)).toBeVisible();
    await periodButton(page, "Datas").click();
    await expect(periodButton(page, "Datas")).toHaveAttribute("aria-pressed", "true");
    // Foco fica no botão; o campo novo é o próximo Tab.
    await expect(periodButton(page, "Datas")).toBeFocused();
    const from = page.getByLabel("De", { exact: true });
    const to = page.getByLabel("Até", { exact: true });
    await expect(from).not.toHaveValue("");
    await expect(to).toHaveValue(today);
    await page.keyboard.press("Tab");
    await expect(from).toBeFocused();
    await from.fill("1999-03-01");
    await to.fill("1999-03-31");

    await expect(phrase(page)).toHaveText("De 1 de março a 31 de março de 1999, as datas que você escolheu.");
    await expect(page.getByRole("heading", { name: "Entregas · 1", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Elogios · 1", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pontos de melhoria · 0", exact: true })).toBeVisible();
    await expect(group(page, "Pontos de melhoria").getByText("Nenhum Ponto de melhoria neste período.")).toBeVisible();
    await expect(group(page, "Entregas").getByText(delivery)).toBeVisible();
    await expect(page.locator('[role="status"]').filter({ hasText: "De 1 de março" })).toHaveText(
      "De 1 de março a 31 de março de 1999: 1 Entrega, 1 Elogio, 0 Pontos de melhoria, 0 Cursos concluídos, 0 Ações feitas.",
    );

    // "Até" antes de "De": a mensagem do core aparece e a lista antiga fica.
    await to.fill("1999-02-01");
    // Retrabalho 1 (Designer 2): o erro é anunciado ao leitor de tela.
    await expect(page.getByRole("alert").filter({ hasText: "A data “Até” vem antes da data “De”." })).toBeVisible();
    await expect(to).toHaveAttribute("aria-invalid", "true");
    await page.screenshot({ path: `${SHOTS}/dates-error.png` });
    await expect(group(page, "Entregas").getByText(delivery)).toBeVisible();

    // Tudo vazio: a frase de período vazio e cada grupo com a sua frase.
    await from.fill("1998-01-01");
    await to.fill("1998-01-02");
    await expect(page.getByText("Nada registrado neste período. Tente um período maior.")).toBeVisible();
    await expect(page.getByText("Nenhuma Entrega neste período.")).toBeVisible();
    await expect(page.getByText("Nenhum Elogio neste período.")).toBeVisible();
    await expect(page.getByText("A data “Até” vem antes da data “De”.")).toHaveCount(0);

    // Sair e voltar reabre no padrão.
    await page.getByRole("link", { name: "Painel", exact: true }).click();
    await page.getByRole("link", { name: "Preparar 1:1", exact: true }).click();
    await expect(periodButton(page, "Datas")).toHaveAttribute("aria-pressed", "false");
  });

  test("Critério 3 · 'Uma Avaliação' usa o 'De' e o 'Até' dela; sem datas fica desativada na escolha", async ({
    page,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    const cycle = unique("Ciclo 1999");
    await post(request, base, "/api/appraisals", { cycle, periodStart: "1999-03-01", periodEnd: "1999-03-31" });
    const undated = unique("Ciclo sem datas");
    await post(request, base, "/api/appraisals", { cycle: undated });

    await page.goto("/#preparar");
    await periodButton(page, "Uma Avaliação").click();
    const select = page.getByLabel("Qual Avaliação?", { exact: true });
    await expect(select).toBeVisible();
    await expect(select.locator("option", { hasText: `${undated} (sem datas)` })).toBeDisabled();
    await select.selectOption({ label: `${cycle} · 01/03/1999 a 31/03/1999` });
    await expect(phrase(page)).toHaveText(`De 1 de março a 31 de março de 1999, o período da Avaliação ${cycle}.`);

    await periodButton(page, "Últimos 3 meses").click();
    await expect(phrase(page)).toHaveText(/, os últimos 3 meses\.$/);
    await expect(select).toHaveCount(0);
  });

  test("Critério 2 · sem Avaliação com 'Até': abre nos últimos 3 meses e as opções de Avaliação ficam desativadas", async ({
    page,
  }) => {
    // O banco é compartilhado: a resposta do core para "últimos 3 meses" faz o papel de "nenhuma Avaliação".
    await page.route("**/api/prepare**", async (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.has("period")) return route.continue();
      url.searchParams.set("period", "last-3-months");
      const res = await route.fetch({ url: url.toString() });
      const body = await res.json();
      await route.fulfill({ response: res, json: { ...body, sinceAppraisalAvailable: false, appraisals: [] } });
    });
    await page.goto("/#preparar");
    await expect(periodButton(page, "Últimos 3 meses")).toHaveAttribute("aria-pressed", "true");
    await expect(phrase(page)).toHaveText(/^De .+, os últimos 3 meses\.$/);
    await expect(page.getByText("Você ainda não tem Avaliação com a data “Até”.")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/no-appraisal.png` });
    for (const name of ["Desde a última Avaliação", "Uma Avaliação"]) {
      const button = periodButton(page, name);
      await expect(button).toHaveAttribute("aria-disabled", "true");
      await expect(button).toHaveAccessibleDescription("Você ainda não tem Avaliação com a data “Até”.");
      await button.focus();
      await expect(button).toBeFocused();
      // Continua no Tab para o leitor de tela explicar, mas Enter e clique não fazem nada.
      await page.keyboard.press("Enter");
      await button.click({ force: true });
    }
    await expect(periodButton(page, "Últimos 3 meses")).toHaveAttribute("aria-pressed", "true");
  });

  test("360 px · sem rolagem lateral com texto longo; falha ao trocar o período mantém a lista e 'Tentar de novo' volta", async ({
    page,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    const long = `${unique("Longa")}-${"semespacos".repeat(15)}`;
    await post(request, base, "/api/deliveries", { date: today, title: long, resultMetric: "x".repeat(200) });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/#preparar");
    await page.locator("#prep-period-l").scrollIntoViewIfNeeded();
    await periodButton(page, "Últimos 3 meses").click();
    await expect(group(page, "Entregas").getByText(long)).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/360.png`, fullPage: true });

    await page.route("**/api/prepare**", (route) => route.abort());
    await periodButton(page, "Datas").click();
    await expect(
      page.getByText("Não foi possível atualizar a lista. O que está na tela continua valendo."),
    ).toBeVisible();
    await expect(group(page, "Entregas").getByText(long)).toBeVisible();
    await page.unroute("**/api/prepare**");
    await page.getByRole("button", { name: "Tentar de novo", exact: true }).click();
    await expect(page.getByText("Não foi possível atualizar a lista.")).toHaveCount(0);
    // Retrabalho 1 (Designer 1): o botão some e o foco vai para o período marcado.
    await expect(periodButton(page, "Datas")).toBeFocused();
    await expect(phrase(page)).toHaveText(/, as datas que você escolheu\.$/);
  });

  test("Retrabalho 1 · a única Avaliação com 'Até' termina hoje: 'Desde a última Avaliação' diz por que está desativada", async ({
    page,
  }) => {
    await page.route("**/api/prepare**", async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      await route.fulfill({
        response: res,
        json: {
          ...body,
          sinceAppraisalAvailable: false,
          appraisals: [{ id: -1, cycle: "Em curso", from: "1999-01-01", to: today }],
        },
      });
    });
    await page.goto("/#preparar");
    const since = periodButton(page, "Desde a última Avaliação");
    await expect(since).toHaveAttribute("aria-disabled", "true");
    await expect(since).toHaveAccessibleDescription("Nenhuma Avaliação terminou antes de hoje.");
    await expect(page.getByText("Você ainda não tem Avaliação com a data “Até”.")).toHaveCount(0);
    await expect(periodButton(page, "Uma Avaliação")).not.toHaveAttribute("aria-disabled", "true");
  });

  // Defeitos abertos na validação do 801 (baixa). Falham hoje de propósito (test.fail): quem corrigir apaga a linha
  // test.fail do defeito, e o teste passa a valer como regressão. Se um deles passar antes, o Playwright avisa.
  test.describe("Defeitos abertos", () => {
    test("D-01 · digitar o ano de 'De' pelo teclado não busca anos incompletos (0001, 0019, 0199)", async ({
      page,
    }) => {
      await page.goto("/#preparar");
      await expect(phrase(page)).toBeVisible();
      await periodButton(page, "Datas").click();
      const from = page.getByLabel("De", { exact: true });
      await expect(from).not.toHaveValue("");
      const asked: string[] = [];
      page.on("request", (r) => {
        if (r.url().includes("/api/prepare")) asked.push(decodeURIComponent(new URL(r.url()).search));
      });
      await from.focus();
      await page.keyboard.type("01061999", { delay: 50 });
      await expect(from).toHaveValue("1999-06-01");
      await expect(phrase(page)).toHaveText(/^De 1 de junho de 1999 a .+, as datas que você escolheu\.$/);
      // Cada ano incompleto vira período: pisca "Escolha uma data que exista." e o leitor de tela ouve "De 1 de junho de 199 a…".
      expect(asked.filter((q) => /=0\d{3}-/.test(q))).toEqual([]);
    });

    test("D-02 · 'Uma Avaliação' desativada diz o porquê também quando a Avaliação só tem 'Até'", async ({ page }) => {
      // O banco é compartilhado: a resposta real ganha uma lista em que nenhuma Avaliação tem "De" e "Até" juntos.
      await page.route("**/api/prepare**", async (route) => {
        const res = await route.fetch();
        const body = await res.json();
        await route.fulfill({
          response: res,
          json: {
            ...body,
            sinceAppraisalAvailable: true,
            appraisals: [{ id: -1, cycle: "Só Até", from: null, to: "1999-03-31" }],
          },
        });
      });
      await page.goto("/#preparar");
      const button = periodButton(page, "Uma Avaliação");
      await expect(button).toHaveAttribute("aria-disabled", "true");
      await expect(button).toHaveAccessibleDescription(/\S/, { timeout: 1000 });
      await expect(button).toHaveAccessibleDescription("Nenhuma Avaliação tem as datas “De” e “Até”.");
    });

    test("D-03 · ao escolher 'Uma Avaliação', o próximo Tab é 'Qual Avaliação?' (docs/design/M8.md §5)", async ({
      page,
      request,
      baseURL,
    }) => {
      const cycle = unique("Ciclo D-03");
      await post(request, baseURL as string, "/api/appraisals", {
        cycle,
        periodStart: "1999-03-01",
        periodEnd: "1999-03-31",
      });
      await page.goto("/#preparar");
      const button = periodButton(page, "Uma Avaliação");
      await button.click();
      await expect(button).toBeFocused();
      await page.keyboard.press("Tab");
      const select = page.getByLabel("Qual Avaliação?", { exact: true });
      expect(await select.evaluate((e) => e === document.activeElement)).toBe(true);
    });
  });
});
