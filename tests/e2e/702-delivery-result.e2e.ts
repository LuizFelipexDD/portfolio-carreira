// Ticket 702 · Tela: Resultado passa a fazer parte da Entrega ("Resultado" e "Número ou métrica"). Escrito ANTES do código.
// Contrato assumido (docs/specs/tests/702.md): os dois campos à vista no formulário (novo e editar), opcionais; o cartão mostra os dois;
// some o "Resultados" do menu, do Painel, do seletor "Novo registro" e da confirmação de apagar Entrega; #resultados leva às Entregas;
// as rotas /api/outcomes* deixam de existir. REST usa result e resultMetric. Nomes únicos: o banco do teste é compartilhado.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { choose } from "./records-menu.ts";

const SHOTS = ".tmp/tester-702";
const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const dialog = (page: Page) => page.getByRole("dialog");
const card = (page: Page, title: string) =>
  page.getByRole("list", { name: "Entregas" }).getByRole("listitem").filter({ hasText: title });

async function seed(request: APIRequestContext, baseURL: string, data: Record<string, unknown>) {
  const res = await request.post("/api/deliveries", { data: { date: today, ...data }, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number };
}

test.describe("702 · Resultado dentro da Entrega", () => {
  test("Critério 1 · O formulário de Entrega novo mostra 'Resultado' e 'Número ou métrica' à vista, sem abrir 'Quer contar mais?'", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Novo registro", exact: true }).click();
    await expect(page.getByLabel("O que você entregou?")).toBeVisible();
    await expect(dialog(page).getByLabel("Resultado", { exact: true })).toBeVisible();
    await expect(dialog(page).getByLabel("Número ou métrica", { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/formulario.png` });
  });

  test("Critério 1 e 2 · Salvar com resultado e número: o cartão mostra os dois, e o texto fica no banco", async ({
    page,
    request,
  }) => {
    const title = unique("Entrega com resultado");
    await page.goto("/");
    await page.getByRole("button", { name: "Novo registro", exact: true }).click();
    await page.getByLabel("O que você entregou?").fill(title);
    await dialog(page).getByLabel("Resultado", { exact: true }).fill("Cortei o tempo de deploy pela metade");
    await dialog(page).getByLabel("Número ou métrica", { exact: true }).fill("-50%");
    await page.getByRole("button", { name: "Salvar Entrega" }).click();
    await page.goto("/#entregas");
    const item = card(page, title);
    await expect(item).toContainText("Cortei o tempo de deploy pela metade");
    await expect(item).toContainText("-50%");
    const list = (await (await request.get("/api/deliveries")).json()) as Array<Record<string, unknown>>;
    expect(list.find((d) => d.title === title)).toMatchObject({
      result: "Cortei o tempo de deploy pela metade",
      resultMetric: "-50%",
    });
    await page.screenshot({ path: `${SHOTS}/cartao.png` });
  });

  test("Critério 1 · Editar: os campos vêm preenchidos, trocam e apagam; Entrega sem resultado não mostra linha vazia", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Entrega editada");
    await seed(request, baseURL as string, { title, result: "Primeiro", resultMetric: "10" });
    await page.goto("/#entregas");
    await choose(page, "Entrega", title, "Editar");
    await expect(dialog(page).getByLabel("Resultado", { exact: true })).toHaveValue("Primeiro");
    await expect(dialog(page).getByLabel("Número ou métrica", { exact: true })).toHaveValue("10");
    await dialog(page).getByLabel("Resultado", { exact: true }).fill("Segundo");
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(card(page, title)).toContainText("Segundo");
    await choose(page, "Entrega", title, "Editar");
    await dialog(page).getByLabel("Resultado", { exact: true }).fill("");
    await dialog(page).getByLabel("Número ou métrica", { exact: true }).fill("");
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(card(page, title)).not.toContainText(/Segundo|Primeiro|null|undefined/);
    const list = (await (await request.get("/api/deliveries")).json()) as Array<Record<string, unknown>>;
    expect(list.find((d) => d.title === title)).toMatchObject({ result: null, resultMetric: null });
  });

  test("Critério 4 · Não existe mais 'Resultados' no menu, no 'Novo registro', no Painel nem na confirmação de apagar a Entrega", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Entrega para apagar");
    await seed(request, baseURL as string, { title, result: "Algum resultado" });
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Resultados/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Novo registro", exact: true }).click();
    await expect(dialog(page).getByRole("button", { name: "Resultado", exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.goto("/#painel");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/resultados?\b/i);
    await page.goto("/#entregas");
    await choose(page, "Entrega", title, "Excluir");
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect(page.getByRole("alertdialog")).not.toContainText(/Resultado/);
    await page.screenshot({ path: `${SHOTS}/apagar.png` });
  });

  test("Critério 4 · O endereço antigo #resultados leva às Entregas", async ({ page }) => {
    await page.goto("/#resultados");
    await expect(page.getByRole("heading", { level: 1, name: "Entregas", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Resultados" })).toHaveCount(0);
  });

  test("Critério 4 · As rotas /api/outcomes deixam de existir (404 em português ou JSON de erro, nunca dados)", async ({
    request,
    baseURL,
  }) => {
    for (const path of ["/api/outcomes", "/api/outcomes/count?deliveryId=1"]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(404);
    }
    const post = await request.post("/api/outcomes", {
      data: { date: today, description: "x" },
      headers: { origin: baseURL as string },
    });
    expect(post.status()).toBe(404);
    const dash = (await (await request.get(`/api/dashboard?year=${today.slice(0, 4)}`)).json()) as {
      counters: Record<string, unknown>;
      months: Array<Record<string, unknown>>;
    };
    expect(dash.counters).not.toHaveProperty("outcomes");
    for (const m of dash.months) expect(m).not.toHaveProperty("outcomes");
  });

  test("Critério 1 · No celular (375 px) os dois campos cabem e o cartão não estoura a largura", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Entrega celular");
    await seed(request, baseURL as string, {
      title,
      result: "Resultado com um texto bem comprido para quebrar linha no celular",
      resultMetric: "120 clientes",
    });
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/#entregas");
    await expect(card(page, title)).toContainText("120 clientes");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/celular.png` });
  });
});
