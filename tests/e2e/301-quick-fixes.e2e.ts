// Ticket 301 · Ajustes rápidos: Painel atualiza sozinho depois do PDI, "Situação" sem o anel do campo de cima
// e o botão "Novo registro" (protótipo M3, SYSTEM.md). Cada teste zera o PDI pela API quando depende dele.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { actionChoose, allActions, choose, expandAction, goalMenu, postAction } from "./pdi-compat.ts";

const TZ = "America/Sao_Paulo";
const dayIn = (offsetDays: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + offsetDays * 86_400_000));
const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const SHORT = "Curto prazo · até 6 meses";
const RELOAD_FAILED =
  "Não foi possível atualizar a lista. O que está na tela continua valendo. Os números do topo podem estar desatualizados.";

async function resetPdi(request: APIRequestContext, baseURL: string) {
  for (const a of await allActions(request)) {
    // 302: Ações de todos os Objetivos
    const del = await request.delete(`/api/pdi/actions/${a.id}`, { data: {}, headers: { origin: baseURL } });
    expect(del.ok()).toBe(true);
  }
}

async function createAction(request: APIRequestContext, baseURL: string, title: string) {
  const res = await postAction(request, baseURL, { term: "short", title, dueDate: dayIn(20) }) /* 302: via Objetivo */;
  expect(res.status()).toBe(201);
}

// Critério 7: o App já recarrega ao focar a janela (ADR 0004), o que esconderia o defeito.
// Aqui o evento "focus" da janela é barrado antes de chegar ao App, e nada usa page.reload().
async function openWithoutWindowFocus(page: Page) {
  await page.addInitScript(() => {
    addEventListener("focus", (e) => e.stopImmediatePropagation(), true);
  });
  await page.goto("/");
}

const pdiCounter = (page: Page) => page.getByRole("group", { name: /Progresso do PDI/ });
const todo = (page: Page) => page.getByRole("region", { name: "O que fazer" });
const goTo = (page: Page, name: string) => page.getByRole("link", { name, exact: true }).click();

test.describe("301 · Painel atualiza sozinho depois do PDI", () => {
  test("Critérios 1 e 7 · Marcar Feita no PDI muda a barra e o checklist do Painel sem recarregar", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    const title = unique("Ação 301");
    await createAction(request, baseURL ?? "", title);
    await openWithoutWindowFocus(page);
    await expect(pdiCounter(page)).toContainText("0 de 1 ação");
    await expect(todo(page).getByText(title)).toBeVisible();

    await goTo(page, "PDI");
    const block = page.getByRole("region", { name: SHORT });
    await expandAction(block, title); // 401: a Ação começa recolhida
    await block.getByRole("button", { name: "Feita", exact: true }).click();
    await expect(page.getByText("Ação marcada como Feita.")).toBeVisible();

    await goTo(page, "Painel");
    await expect(pdiCounter(page)).toContainText("1 de 1 ação");
    await expect(pdiCounter(page).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
    await expect(todo(page).getByText(title)).toHaveCount(0);
  });

  test("Critério 2 · Criar, editar e apagar Ação e salvar o Objetivo também chegam ao Painel", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    // 302: a Ação nasce num Objetivo; o teste cria o seu pela API, com texto único.
    const goalText = unique("Objetivo 301");
    const goalRes = await request.post("/api/pdi/goals", {
      data: { term: "short", text: goalText },
      headers: { origin: baseURL ?? "" },
    });
    expect(goalRes.status()).toBe(201);
    await openWithoutWindowFocus(page);
    const title = unique("Criada na tela");
    const block = page.getByRole("region", { name: SHORT });

    await goTo(page, "PDI");
    await block.getByRole("button", { name: `+ Ação no Objetivo ${goalText}`, exact: true }).click(); // 402
    await page.getByLabel("Ação", { exact: true }).fill(title);
    await page.getByLabel("Prazo", { exact: true }).fill(dayIn(15));
    await page.getByRole("button", { name: "Adicionar Ação", exact: true }).click();
    await expect(page.getByText("Ação criada como A fazer.")).toBeVisible();
    await goTo(page, "Painel");
    await expect(todo(page).getByText(title)).toBeVisible();

    const renamed = unique("Editada na tela");
    await goTo(page, "PDI");
    await actionChoose(block, title, "Editar"); // 401: menu de 3 pontinhos
    await page.getByLabel("Ação", { exact: true }).fill(renamed);
    await page.getByRole("button", { name: "Salvar Ação", exact: true }).click();
    await expect(page.getByText("Ação atualizada.")).toBeVisible();
    await goTo(page, "Painel");
    await expect(todo(page).getByText(renamed)).toBeVisible();

    // Salvar o Objetivo passa pelo mesmo ponto único: o Painel busca de novo (prova pela chamada ao dashboard).
    await goTo(page, "PDI");
    // 302 + sugestão do Reviewer: seletor exato do botão do Objetivo (antes /objetivo/i com .first()).
    const goalWrite = goalMenu(block, goalText); // 401: Editar no menu do Objetivo, nome exato
    await choose(goalWrite, "Editar");
    await block.getByLabel("Objetivo", { exact: true }).fill(unique("Objetivo 301 editado"));
    const dashboardCall = page.waitForRequest((r) => r.url().endsWith("/api/dashboard") && r.method() === "GET");
    await page.getByRole("button", { name: "Salvar Objetivo", exact: true }).click();
    await dashboardCall;
    await expect(page.getByText("Objetivo salvo.", { exact: true })).toBeVisible();

    await actionChoose(block, renamed, "Excluir");
    await page.getByRole("alertdialog").getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByText("Ação apagada.")).toBeVisible();
    await goTo(page, "Painel");
    await expect(todo(page).getByText(renamed)).toHaveCount(0);
  });

  test("Critério 6 · Se o Painel não consegue recarregar, o PDI segue com o aviso dele e o Painel avisa", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    const title = unique("Ação com falha");
    await createAction(request, baseURL ?? "", title);
    await openWithoutWindowFocus(page);
    await expect(pdiCounter(page)).toContainText("0 de 1 ação");

    await page.route("**/api/dashboard", (route) => route.fulfill({ status: 500, body: "{}" }));
    await goTo(page, "PDI");
    await expandAction(page, title); // 401: a Ação começa recolhida
    await page.getByRole("region", { name: SHORT }).getByRole("button", { name: "Feita", exact: true }).click();
    await expect(page.getByText("Ação marcada como Feita.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Seu PDI" })).toBeVisible();

    await goTo(page, "Painel");
    await expect(page.getByText(RELOAD_FAILED)).toBeVisible();
    await expect(pdiCounter(page)).toContainText("0 de 1 ação");
  });
});

test.describe("301 · Formulário de Curso", () => {
  test('Critério 3 · Com "Nome" em foco, "Situação" mantém a cor e o anel de foco não encosta nele', async ({
    page,
  }) => {
    await page.goto("/#cursos");
    await page.getByRole("button", { name: "Novo registro", exact: true }).click();
    const name = page.getByLabel("Qual é o nome do Curso?", { exact: true });
    const legend = page.locator("legend", { hasText: "Situação" });
    const color = () => legend.evaluate((e) => getComputedStyle(e).color);
    const before = await color();

    await name.click();
    await expect(name).toBeFocused();
    expect(await color()).toBe(before);
    // Anel de foco: 3px de contorno deslocado 3px. Ele precisa terminar antes do título começar.
    const field = await name.boundingBox();
    const title = await legend.boundingBox();
    if (!field || !title) throw new Error("campo ou título sem caixa");
    expect(title.y).toBeGreaterThanOrEqual(field.y + field.height + 6);
  });
});

test.describe('301 · Botão "Novo registro"', () => {
  test("Critério 4 · Abre a gaveta com o seletor de tipos e, ao fechar, o foco volta a ele", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "+ Registrar" })).toHaveCount(0);
    const rec = page.getByRole("button", { name: "Novo registro", exact: true });
    await rec.focus();
    await page.keyboard.press("Enter");
    const drawer = page.getByRole("dialog");
    await expect(drawer.getByRole("group", { name: "O que você quer registrar?" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(rec).toBeFocused();
  });

  test("Critério 4 · No celular (390 px) ocupa a largura e tem pelo menos 44 px de altura", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const box = await page.getByRole("button", { name: "Novo registro", exact: true }).boundingBox();
    if (!box) throw new Error("botão sem caixa");
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThan(300);
  });

  for (const [hash, plural, text] of [
    ["cursos", "courses", "Nenhum Curso ainda. Use Novo registro para guardar o primeiro."],
    ["feedbacks", "feedbacks", "Nenhum Feedback ainda. Use Novo registro para guardar o primeiro."],
    ["resultados", "outcomes", "Nenhum Resultado ainda. Use Novo registro para guardar o primeiro."],
  ] as const) {
    test(`Critério 5 · Lista vazia de ${hash} cita o nome novo do botão`, async ({ page }) => {
      await page.route(`**/api/${plural}`, (route) =>
        route.request().method() === "GET" ? route.fulfill({ json: [] }) : route.continue(),
      );
      await page.goto(`/#${hash}`);
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    });
  }

  test("Critério 5 · Lista vazia de Entregas cita o nome novo do botão", async ({ page }) => {
    await page.route("**/api/deliveries", (route) =>
      route.request().method() === "GET" ? route.fulfill({ json: [] }) : route.continue(),
    );
    await page.goto("/#entregas");
    await expect(
      page.getByText("Nenhuma Entrega ainda. Use Novo registro para guardar a primeira.", { exact: true }),
    ).toBeVisible();
  });
});
