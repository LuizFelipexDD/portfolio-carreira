// Ticket 203 · Testes de aceitação na costura da Tela (escritos ANTES do código; ticket de risco).
// Textos do protótipo docs/design/prototypes/M2/index.html e da seção 9 do SYSTEM.md: menu "Resultados", "+ Registrar"
// com seletor de tipo "Resultado", "Quando?", "Qual foi o impacto?", "Número ou métrica", grupo "Entregas ligadas"
// com contagem "N ligadas" e caixas com o título da Entrega, "Buscar Entrega", "Salvar Resultado", "Sem Entrega
// ligada", "Editar Resultado …", "Apagar Resultado …", "Apagar o Resultado?" com foco em Cancelar, "Resultado
// apagado.", Lixeira com etiqueta "Resultado", "Resultado restaurado." e, ao apagar a Entrega, "Ela está ligada a
// N Resultados; eles continuam, sem mostrar esta Entrega." (N do core).
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { choose } from "./records-menu.ts";

const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
/** Começa pelo pedaço único: o nome do botão pode cortar descrições longas. */
const unique = (label: string) => `${Math.random().toString(36).slice(2, 8)} ${label}`.slice(0, 26);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const RELOAD_ALERT = "Não foi possível atualizar a lista. O que está na tela continua valendo.";

async function newDelivery(request: APIRequestContext, baseURL: string, title: string, date = today) {
  const res = await request.post("/api/deliveries", { data: { date, title }, headers: { origin: baseURL } });
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: number };
}
async function newOutcome(
  request: APIRequestContext,
  baseURL: string,
  description: string,
  deliveryIds: number[] = [],
) {
  const res = await request.post("/api/outcomes", {
    data: { date: today, description, deliveryIds },
    headers: { origin: baseURL },
  });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number };
}
const dialog = (page: Page) => page.getByRole("dialog");
const confirm = (page: Page) => page.getByRole("alertdialog");
const row = (page: Page, text: string) => page.getByRole("listitem").filter({ hasText: text });
const picker = (page: Page) => dialog(page).getByRole("group", { name: /^Entregas ligadas/ });
const box = (page: Page, title: string) => picker(page).getByRole("checkbox", { name: new RegExp(esc(title)) });
/** 502: Editar e Excluir ficam no menu de 3 pontinhos "Opções do Resultado …". */
const dotsOf = (page: Page, description: string) =>
  page.getByRole("button", { name: new RegExp(`^Opções do Resultado ${esc(description)}`) });
async function pick(page: Page, item: "Editar" | "Excluir", description: string) {
  await dotsOf(page, description).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}

async function openResults(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Resultados", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Resultados", exact: true })).toBeVisible();
}
async function openNewResult(page: Page) {
  await page.getByRole("button", { name: "Novo registro", exact: true }).click();
  await dialog(page).getByRole("button", { name: "Resultado", exact: true }).click();
}
const focusedInside = (page: Page, role: string) =>
  page.evaluate((r) => {
    const el = document.activeElement;
    if (!el || el === document.body) return "body";
    return el.closest(`[role=${r}]`) ? "dentro" : `fora: ${el.textContent?.trim() || el.tagName}`;
  }, role);

test.describe("203 · Tela · Resultados", () => {
  test("Critério 1 · Data e descrição sem Entrega: aparece na lista com 'Sem Entrega ligada'", async ({ page }) => {
    const description = unique("Deploy mais rápido");
    await openResults(page);
    await openNewResult(page);
    await expect(dialog(page).getByLabel("Quando?", { exact: true })).toBeFocused();
    await dialog(page).getByLabel("Qual foi o impacto?", { exact: true }).fill(description);
    await dialog(page).getByLabel("Número ou métrica", { exact: true }).fill("40%");
    await dialog(page).getByRole("button", { name: "Salvar Resultado", exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(row(page, description)).toContainText("40%");
    await expect(row(page, description)).toContainText("Sem Entrega ligada");
  });

  test("Critério 2 · Sem data e sem descrição: avisos em português, foco no primeiro campo, nada salvo", async ({
    page,
    request,
  }) => {
    const total = async () => ((await (await request.get("/api/outcomes")).json()) as unknown[]).length;
    const before = await total();
    await openResults(page);
    await openNewResult(page);
    await dialog(page).getByLabel("Quando?", { exact: true }).fill("");
    await dialog(page).getByRole("button", { name: "Salvar Resultado", exact: true }).click();
    await expect(dialog(page)).toContainText("Escolha a data do Resultado.");
    await expect(dialog(page)).toContainText("Descreva o impacto.");
    await expect(dialog(page).getByLabel("Quando?", { exact: true })).toBeFocused();
    expect(await total()).toBe(before);
  });

  test("Critério 3 · Liga 2 Entregas (contagem ao vivo); a lista mostra as 2; ao editar tira uma e depois todas", async ({
    page,
    request,
    baseURL,
  }) => {
    const a = unique("Entrega A");
    const b = unique("Entrega B");
    await newDelivery(request, baseURL ?? "", a);
    await newDelivery(request, baseURL ?? "", b);
    const description = unique("Com duas Entregas");
    await openResults(page);
    await openNewResult(page);
    await dialog(page).getByLabel("Qual foi o impacto?", { exact: true }).fill(description);
    await box(page, a).check();
    await box(page, b).check();
    await expect(picker(page)).toHaveAccessibleName(/2 ligadas/);
    await dialog(page).getByRole("button", { name: "Salvar Resultado", exact: true }).click();
    await expect(row(page, description)).toContainText(a);
    await expect(row(page, description)).toContainText(b);

    await pick(page, "Editar", description);
    await expect(box(page, a)).toBeChecked(); // edição já vem marcada
    await box(page, a).uncheck();
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(page.getByText("Resultado atualizado.")).toBeVisible();
    await expect(row(page, description)).toContainText(b);
    await expect(row(page, description)).not.toContainText(a);
    await expect(dotsOf(page, description)).toBeFocused();

    await pick(page, "Editar", description);
    await box(page, b).uncheck();
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(row(page, description)).toContainText("Sem Entrega ligada");
  });

  test("Critério 7, 4 e 5 · Apagar Entrega avisa 'ligada a 2 Resultados'; eles ficam sem ela; restaurar a traz", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Entrega ligada");
    const other = unique("Entrega que fica");
    const { id } = await newDelivery(request, baseURL ?? "", title);
    const { id: otherId } = await newDelivery(request, baseURL ?? "", other);
    const r1 = unique("Resultado um");
    const r2 = unique("Resultado dois");
    await newOutcome(request, baseURL ?? "", r1, [id, otherId]);
    await newOutcome(request, baseURL ?? "", r2, [id]);

    await page.goto("/");
    await page.getByRole("link", { name: "Entregas", exact: true }).click();
    await choose(page, "Entrega", title, "Excluir");
    await expect(confirm(page)).toContainText(
      "Ela está ligada a 2 Resultados; eles continuam, sem mostrar esta Entrega.",
    );
    await expect(confirm(page).getByRole("button", { name: "Cancelar", exact: true })).toBeFocused();
    await confirm(page).getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByText("Entrega apagada.")).toBeVisible();

    // Entrega sem Resultado ligado: a confirmação não fala de Resultados.
    const free = unique("Entrega solta");
    await newDelivery(request, baseURL ?? "", free);
    await page.reload();
    await choose(page, "Entrega", free, "Excluir");
    await expect(confirm(page)).not.toContainText("Resultado");
    await confirm(page).getByRole("button", { name: "Cancelar", exact: true }).click();

    await openResults(page);
    await expect(row(page, r1)).toContainText(other);
    await expect(row(page, r1)).not.toContainText(title);
    await expect(row(page, r2)).toContainText("Sem Entrega ligada");

    // A gaveta só oferece Entregas ativas.
    await openNewResult(page);
    await expect(box(page, title)).toHaveCount(0);
    await expect(box(page, other)).toHaveCount(1);
    await page.keyboard.press("Escape");

    await page.getByRole("link", { name: "Lixeira", exact: true }).click();
    await row(page, title)
      .getByRole("button", { name: new RegExp(`^Restaurar ${esc(title)}`) })
      .click();
    await expect(page.getByText("Entrega restaurada.")).toBeVisible();
    await openResults(page);
    await expect(row(page, r1)).toContainText(title);
    await expect(row(page, r2)).toContainText(title);
  });

  test("R3 · Editar o Resultado com a Entrega na Lixeira não perde a ligação: restaurar a mostra de novo", async ({
    page,
    request,
    baseURL,
  }) => {
    const hidden = unique("Entrega escondida");
    const { id } = await newDelivery(request, baseURL ?? "", hidden);
    const description = unique("Editado no meio");
    await newOutcome(request, baseURL ?? "", description, [id]);
    expect(
      (await request.delete(`/api/deliveries/${id}`, { data: {}, headers: { origin: baseURL ?? "" } })).status(),
    ).toBe(204);
    await openResults(page);
    await pick(page, "Editar", description);
    await dialog(page).getByLabel("Número ou métrica", { exact: true }).fill("10%");
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(row(page, description)).toContainText("10%");
    const restore = await request.post(`/api/trash/delivery/${id}/restore`, {
      data: {},
      headers: { origin: baseURL ?? "" },
    });
    expect(restore.status()).toBe(204);
    await page.reload();
    await expect(row(page, description)).toContainText(hidden);
  });

  test("Critério 6 · Cancelar não muda; apagar vai à Lixeira como Resultado; restaurar volta com as ligações", async ({
    page,
    request,
    baseURL,
  }) => {
    const linked = unique("Entrega do Resultado");
    const { id } = await newDelivery(request, baseURL ?? "", linked);
    const description = unique("Para a Lixeira");
    await newOutcome(request, baseURL ?? "", description, [id]);
    await openResults(page);
    const del = dotsOf(page, description);
    await pick(page, "Excluir", description);
    await expect(confirm(page)).toContainText("Apagar o Resultado?");
    await expect(confirm(page).getByRole("button", { name: "Cancelar", exact: true })).toBeFocused();
    await confirm(page).getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(del).toBeFocused();

    await pick(page, "Excluir", description);
    await confirm(page).getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByText("Resultado apagado.")).toBeVisible();
    await expect(page.getByText(description)).toHaveCount(0);

    await page.getByRole("link", { name: "Lixeira", exact: true }).click();
    const trashRow = row(page, description);
    await expect(trashRow.getByText("Resultado", { exact: true })).toBeVisible();
    await trashRow.getByRole("button", { name: new RegExp(`^Restaurar ${esc(description)}`) }).click();
    await expect(page.getByText("Resultado restaurado.")).toBeVisible();
    await openResults(page);
    await expect(row(page, description)).toContainText(linked);
  });

  for (const key of ["Tab", "Shift+Tab"] as const) {
    test(`Cuidado de tela · Com a gaveta aberta, ${key} não sai dela; Esc fecha e o foco volta a "Novo registro"`, async ({
      page,
      request,
      baseURL,
    }) => {
      await newDelivery(request, baseURL ?? "", unique("Para ter caixas"));
      await openResults(page);
      const origin = page.getByRole("button", { name: "Novo registro", exact: true });
      await openNewResult(page);
      for (let i = 0; i < 16; i++) {
        await page.keyboard.press(key);
        expect(await focusedInside(page, "dialog"), `${key} nº ${i + 1}`).not.toMatch(/^fora/);
      }
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);
      await expect(origin).toBeFocused();
    });
  }

  test("Cuidado de tela · Com a confirmação de apagar aberta, Tab não sai dela", async ({ page, request, baseURL }) => {
    const description = unique("Preso no Tab");
    await newOutcome(request, baseURL ?? "", description);
    await openResults(page);
    await pick(page, "Excluir", description);
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      expect(await focusedInside(page, "alertdialog")).not.toMatch(/^fora/);
    }
  });

  test("Cuidado de tela · Falha ao salvar: aviso em português, gaveta, texto e Entregas marcadas ficam", async ({
    page,
    request,
    baseURL,
  }) => {
    const a = unique("Entrega marcada");
    await newDelivery(request, baseURL ?? "", a);
    const kept = unique("Já existente");
    await newOutcome(request, baseURL ?? "", kept);
    await openResults(page);
    await page.route("**/api/outcomes", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
        : route.continue(),
    );
    const description = unique("Não pode perder");
    await openNewResult(page);
    await dialog(page).getByLabel("Qual foi o impacto?", { exact: true }).fill(description);
    await box(page, a).check();
    await dialog(page).getByRole("button", { name: "Salvar Resultado", exact: true }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByLabel("Qual foi o impacto?", { exact: true })).toHaveValue(description);
    await expect(box(page, a)).toBeChecked();
    await expect(dialog(page).getByRole("alert")).toHaveText(/[ãçéó]|Não/);
    await expect(page.getByText(kept)).toBeVisible();
  });

  test("Cuidado de tela · Falha ao recarregar a lista: aviso da seção 9, a lista anterior e o foco ficam", async ({
    page,
    request,
    baseURL,
  }) => {
    const kept = unique("Continua visível");
    await newOutcome(request, baseURL ?? "", kept);
    await openResults(page);
    await expect(page.getByText(kept)).toBeVisible();
    await page.route("**/api/outcomes", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
        : route.continue(),
    );
    await openNewResult(page);
    await dialog(page).getByLabel("Qual foi o impacto?", { exact: true }).fill(unique("Gravou sem recarregar"));
    await dialog(page).getByRole("button", { name: "Salvar Resultado", exact: true }).click();
    await expect(page.getByText(kept)).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: RELOAD_ALERT })).toBeVisible();
    expect(await page.evaluate(() => document.activeElement === document.body), "foco não pode ficar no <body>").toBe(
      false,
    );
  });
});
