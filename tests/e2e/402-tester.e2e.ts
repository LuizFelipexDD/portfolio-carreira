// Ticket 402 · Bordas do Tester: criar pelo "+ Ação neste Objetivo" nos 3 prazos e em Objetivos vizinhos
// (conferido também na API), editar prazo e título sem trocar de Objetivo, excluir e restaurar da Lixeira,
// etiqueta no Painel, falha da API ao criar (formulário, texto e foco mantidos) e título vazio.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { actionChoose, addActionInGoal, expandAction, resetPdi } from "./pdi-compat.ts";

const unique = (l: string) => `${l} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
type Term = "short" | "medium" | "long";
type Goal = { id: number; text: string; actions: { id: number; title: string; dueDate: string | null }[] };

let origin = "";
async function apiGoal(request: APIRequestContext, term: Term, text: string) {
  const res = await request.post("/api/pdi/goals", { data: { term, text }, headers: { origin } });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { id: number }).id;
}
async function goals(request: APIRequestContext): Promise<Goal[]> {
  const res = await request.get("/api/pdi");
  return ((await res.json()) as { blocks: { goals: Goal[] }[] }).blocks.flatMap((b) => b.goals);
}
async function goalOf(request: APIRequestContext, title: string) {
  return (await goals(request)).find((g) => g.actions.some((a) => a.title === title))?.id;
}
async function openPdi(page: Page) {
  await page.goto("/#pdi");
  await expect(page.getByRole("heading", { level: 1, name: "Seu PDI", exact: true })).toBeVisible();
}
async function createIn(page: Page, goalId: number, title: string, due: string) {
  await addActionInGoal(page, goalId).click();
  await page.getByLabel("Ação", { exact: true }).fill(title);
  await page.getByLabel("Prazo", { exact: true }).fill(due);
  await page.getByRole("button", { name: "Adicionar Ação", exact: true }).click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
}

test.beforeEach(async ({ request, baseURL }) => {
  origin = baseURL ?? "";
  await resetPdi(request, origin);
});

test.describe("402 · Tester", () => {
  test("Criar nos 3 prazos e em 2 Objetivos do mesmo prazo: cada Ação fica no Objetivo do botão (API)", async ({
    page,
    request,
  }) => {
    const ids = {
      s1: await apiGoal(request, "short", unique("Curto A")),
      s2: await apiGoal(request, "short", unique("Curto B")),
      m: await apiGoal(request, "medium", unique("Médio")),
      l: await apiGoal(request, "long", unique("Longo")),
    };
    await openPdi(page);
    const titles: Record<string, string> = {};
    for (const [k, id] of Object.entries(ids)) {
      const t = unique(`Ação ${k}`);
      titles[k] = t;
      await createIn(page, id, t, "2031-02-10");
    }
    for (const [k, id] of Object.entries(ids)) expect(await goalOf(request, titles[k] ?? "")).toBe(id);
  });

  test("Editar título e data da Ação mantém o Objetivo, também depois de recarregar", async ({ page, request }) => {
    const g1 = await apiGoal(request, "medium", unique("Dono"));
    const g2 = await apiGoal(request, "medium", unique("Vizinho"));
    const title = unique("Original");
    await openPdi(page);
    await createIn(page, g1, title, "2031-01-01");
    const renamed = unique("Renomeada");
    await actionChoose(page, title, "Editar");
    await page.getByLabel("Ação", { exact: true }).fill(renamed);
    await page.getByLabel("Prazo", { exact: true }).fill("2032-06-30");
    await page.getByRole("button", { name: "Salvar Ação", exact: true }).click();
    await expect(page.getByText(renamed, { exact: true })).toBeVisible();
    expect(await goalOf(request, renamed)).toBe(g1);
    const edited = (await goals(request)).find((g) => g.id === g1)?.actions[0];
    expect(edited?.dueDate).toBe("2032-06-30");
    expect((await goals(request)).find((g) => g.id === g2)?.actions).toHaveLength(0);
    await page.reload();
    await expect(page.getByText(renamed, { exact: true })).toBeVisible();
  });

  test("Ação criada pela tela: Painel mostra a etiqueta; excluída e restaurada volta ao mesmo Objetivo", async ({
    page,
    request,
  }) => {
    const text = unique("Liderança");
    const g = await apiGoal(request, "short", text);
    await apiGoal(request, "short", unique("Outro"));
    const title = unique("Volta da Lixeira");
    await openPdi(page);
    await createIn(page, g, title, "2031-03-03");

    await page.goto("/");
    const item = page
      .getByRole("region", { name: "O que fazer", exact: true })
      .getByRole("listitem")
      .filter({ hasText: title });
    await expect(item).toContainText(`Objetivo: ${text}`);

    await openPdi(page);
    await actionChoose(page, title, "Excluir");
    await page.getByRole("alertdialog").getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByText(title, { exact: true })).toHaveCount(0);
    await expect(addActionInGoal(page, g)).toBeFocused();
    await page.goto("/#lixeira");
    await page.getByRole("button", { name: `Restaurar ${title}`, exact: true }).click();
    await expect(page.getByRole("button", { name: `Restaurar ${title}`, exact: true })).toHaveCount(0);
    expect(await goalOf(request, title)).toBe(g);
    await openPdi(page);
    await expandAction(page, title);
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  });

  test("API falha ao criar: formulário fica aberto com o texto, nada é criado; título vazio não cria", async ({
    page,
    request,
  }) => {
    const g = await apiGoal(request, "long", unique("Falha"));
    await openPdi(page);
    await page.route("**/api/pdi/actions", (r) =>
      r.request().method() === "POST" ? r.fulfill({ status: 500, body: "{}" }) : r.continue(),
    );
    const title = unique("Não salva");
    await addActionInGoal(page, g).click();
    await page.getByLabel("Ação", { exact: true }).fill(title);
    await page.getByRole("button", { name: "Adicionar Ação", exact: true }).click();
    await expect(page.getByLabel("Ação", { exact: true })).toHaveValue(title);
    await expect(page.getByRole("button", { name: "Adicionar Ação", exact: true })).toBeVisible();
    const focused = await page.evaluate(() => document.activeElement?.tagName);
    expect(focused).not.toBe("BODY");
    await page.unroute("**/api/pdi/actions");

    await page.getByLabel("Ação", { exact: true }).fill("   ");
    await page.getByRole("button", { name: "Adicionar Ação", exact: true }).click();
    await expect(page.getByLabel("Ação", { exact: true })).toBeVisible();
    expect((await goals(request)).find((x) => x.id === g)?.actions).toHaveLength(0);
  });
});
