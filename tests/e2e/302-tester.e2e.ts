// Ticket 302 · Tentativas do Tester de quebrar além dos 41: duplo clique ao criar Objetivo e Ação, e o Painel
// igual aos dados da tela PDI depois de cada mudança, sem recarregar e com o foco da janela barrado.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { choose, goalMenu } from "./pdi-compat.ts";

const SHORT = "Curto prazo · até 6 meses";
type Pdi = { blocks: { done?: number; total?: number; goals: { id: number; actions: { id: number }[] }[] }[] };
const unique = (label: string) => `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const region = (page: Page) => page.getByRole("region", { name: SHORT, exact: true });
const goalCard = (page: Page, text: string) => page.getByRole("article", { name: `Objetivo: ${text}`, exact: true });
let origin = "";

async function pdi(request: APIRequestContext) {
  return (await (await request.get("/api/pdi")).json()) as Pdi;
}
test.beforeEach(async ({ request, baseURL }) => {
  origin = baseURL ?? "";
  for (const b of (await pdi(request)).blocks)
    for (const g of b.goals)
      expect((await request.delete(`/api/pdi/goals/${g.id}`, { data: {}, headers: { origin } })).ok()).toBe(true);
});

test("302 Tester · Duplo clique em Adicionar Objetivo e em Adicionar Ação grava uma vez só", async ({
  page,
  request,
}) => {
  const text = unique("Duplo");
  await page.goto("/#pdi");
  await region(page).getByRole("button", { name: "+ Novo Objetivo", exact: true }).click();
  await page.getByLabel("Objetivo", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Adicionar Objetivo", exact: true }).dblclick();
  await expect(goalCard(page, text)).toHaveCount(1);
  await expect.poll(async () => (await pdi(request)).blocks.flatMap((b) => b.goals).length).toBe(1);

  await goalCard(page, text)
    .getByRole("button", { name: `+ Ação no Objetivo ${text}`, exact: true })
    .click();
  await page.getByLabel("Ação", { exact: true }).fill(unique("Ação dupla"));
  await page.getByLabel("Prazo", { exact: true }).fill("2030-02-01");
  await page.getByRole("button", { name: "Adicionar Ação", exact: true }).dblclick();
  await expect(page.getByText("Ação criada como A fazer.")).toBeVisible();
  await page.waitForTimeout(500);
  const actions = (await pdi(request)).blocks.flatMap((b) => b.goals.flatMap((g) => g.actions));
  expect(actions).toHaveLength(1);
});

test("302 Tester · Painel bate com o PDI depois de criar Objetivo, criar Ação, marcar Feita e apagar Objetivo", async ({
  page,
  request,
}) => {
  await page.addInitScript(() => addEventListener("focus", (e) => e.stopImmediatePropagation(), true));
  await page.goto("/");
  const counter = page.getByRole("group", { name: /Progresso do PDI/ });
  const goTo = (name: string) => page.getByRole("link", { name, exact: true }).click();
  const expectPanelMatches = async () => {
    const blocks = (await pdi(request)).blocks;
    const done = blocks.reduce((s, b) => s + (b.done ?? 0), 0);
    const total = blocks.reduce((s, b) => s + (b.total ?? 0), 0);
    await goTo("Painel");
    if (total > 0) await expect(counter).toContainText(`${done} de ${total}`);
    else await expect(counter).not.toContainText(/[1-9]\d* de/);
  };

  const g1 = unique("Painel A");
  const g2 = unique("Painel B");
  for (const g of [g1, g2]) {
    await goTo("PDI");
    await region(page).getByRole("button", { name: "+ Novo Objetivo", exact: true }).click();
    await page.getByLabel("Objetivo", { exact: true }).fill(g);
    await page.getByRole("button", { name: "Adicionar Objetivo", exact: true }).click();
    await expect(goalCard(page, g)).toBeVisible();
    await goTo("PDI");
    await goalCard(page, g)
      .getByRole("button", { name: `+ Ação no Objetivo ${g}`, exact: true })
      .click();
    await page.getByLabel("Ação", { exact: true }).fill(unique(`Ação de ${g}`));
    await page.getByLabel("Prazo", { exact: true }).fill("2030-03-01");
    await page.getByRole("button", { name: "Adicionar Ação", exact: true }).click();
    await expect(page.getByText("Ação criada como A fazer.")).toBeVisible();
    await expectPanelMatches();
  }
  await goTo("PDI");
  // 401: a Ação começa recolhida; abrir o cartão (título + seta) antes de marcar Feita.
  await goalCard(page, g1)
    .getByRole("button", { name: new RegExp(`^Ação de ${g1} `) })
    .click();
  await goalCard(page, g1).getByRole("button", { name: "Feita", exact: true }).click();
  await expect(page.getByText("Ação marcada como Feita.")).toBeVisible();
  await expectPanelMatches();
  await expect(counter).toContainText("1 de 2");

  await goTo("PDI");
  await choose(goalMenu(goalCard(page, g2), g2), "Excluir"); // 401: menu de 3 pontinhos
  await page.getByRole("alertdialog").getByRole("button", { name: "Apagar", exact: true }).click();
  await expect(goalCard(page, g2)).toHaveCount(0);
  await expectPanelMatches();
  await expect(counter).toContainText("1 de 1");
});
