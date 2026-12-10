// Ticket 102 · Testes de aceitação na costura da Tela (Playwright + Edge contra `npm run dev`).
// O servidor de dev usa uma pasta de dados temporária (ver playwright.config.ts).
// Sem depender de ordem: cada teste usa títulos únicos; o do PDI vazio zera o PDI pela API antes.
// Nomes visíveis vêm do protótipo C (docs/specs/tests/102.md).
import { type APIRequestContext, expect, type Locator, type Page, test } from "@playwright/test";
import {
  actionChoose,
  actionToggle,
  addActionInGoal,
  ensureGoal,
  expandAction,
  postAction,
  resetPdi,
} from "./pdi-compat.ts";

const TZ = "America/Sao_Paulo";
const dayIn = (offsetDays: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + offsetDays * 86_400_000));
const brDate = (iso: string) => iso.split("-").reverse().join("/");
const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const BLOCKS = {
  short: "Curto prazo · até 6 meses",
  medium: "Médio prazo · 6 a 18 meses",
  long: "Longo prazo · mais de 18 meses",
} as const;
type Term = keyof typeof BLOCKS;

const region = (page: Page, term: Term) => page.getByRole("region", { name: BLOCKS[term] });

/** O cartão da Ação: o ancestral mais próximo do botão que abre a Ação T (401: título + seta). */
const card = (page: Page, title: string): Locator =>
  actionToggle(page, title).locator('xpath=ancestor::div[contains(concat(" ", @class, " "), " pdi-act ")][1]');

async function openPdi(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "PDI", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Seu PDI" })).toBeVisible();
}

async function apiCreate(request: APIRequestContext, baseURL: string, body: Record<string, unknown>) {
  const res = await postAction(request, baseURL, body as { term: string; title: string }); // 302: via Objetivo
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: number };
}

async function apiResetPdi(request: APIRequestContext, baseURL: string) {
  await resetPdi(request, baseURL); // 302: apagar cada Objetivo leva as Ações junto
}

async function addAction(page: Page, term: Term, title: string, dueDate: string) {
  // 302: a Ação nasce num Objetivo; o helper garante um no prazo pela API antes de abrir o formulário.
  const goalId = await ensureGoal(page.request, new URL(page.url()).origin, term);
  await page.reload();
  await addActionInGoal(region(page, term), goalId).click(); // 402: pelo botão do Objetivo
  await page.getByLabel("Ação", { exact: true }).fill(title);
  await page.getByLabel("Prazo", { exact: true }).fill(dueDate);
  await page.getByRole("button", { name: "Adicionar Ação" }).click();
}

test.describe("102 · Tela PDI", () => {
  test("Critério 1 · Dado um PDI vazio, quando abro a tela, vejo os 3 blocos com o convite para escrever o objetivo e nenhuma barra", async ({
    page,
    request,
    baseURL,
  }) => {
    await apiResetPdi(request, baseURL ?? "");
    await openPdi(page);

    for (const term of Object.keys(BLOCKS) as Term[]) {
      const r = region(page, term);
      await expect(r).toBeVisible();
      // 302: o convite agora é "+ Novo Objetivo" e o prazo vazio diz "Nenhum Objetivo ainda.".
      await expect(r.getByRole("button", { name: "+ Novo Objetivo" })).toBeVisible();
      await expect(r.getByText(/^Nenhum Objetivo ainda\./)).toBeVisible();
      await expect(r.getByRole("progressbar")).toHaveCount(0);
      await expect(r.getByText(/ações feitas/)).toHaveCount(0);
    }
  });

  test("Critério 2 · Quando escrevo e salvo o objetivo de um bloco, ele continua lá depois de recarregar", async ({
    page,
  }) => {
    const goal = unique("Chegar a Sênior");
    await openPdi(page);
    const r = region(page, "medium");

    // 302: "+ Novo Objetivo", campo "Objetivo" e "Adicionar Objetivo" (vários Objetivos por prazo).
    await r.getByRole("button", { name: "+ Novo Objetivo" }).click();
    await r.getByLabel("Objetivo", { exact: true }).fill(goal);
    await page.getByRole("button", { name: "Adicionar Objetivo" }).click();
    await expect(r.getByText(goal)).toBeVisible();

    await page.reload();
    await expect(region(page, "medium").getByText(goal)).toBeVisible();
  });

  test("Critério 3 · Quando crio uma Ação com título e prazo, ela aparece no bloco como A fazer, com o prazo", async ({
    page,
  }) => {
    const title = unique("Curso de oratória");
    const due = dayIn(30);
    await openPdi(page);

    await addAction(page, "short", title, due);

    const c = card(page, title);
    await expect(c).toBeVisible();
    await expect(region(page, "short").getByText(title)).toBeVisible();
    await expandAction(page, title); // 401: a Ação nasce recolhida
    await expect(c.getByText(`Prazo: ${brDate(due)}`)).toBeVisible();
    await expect(c.getByRole("button", { name: "A fazer" })).toHaveAttribute("aria-pressed", "true");
  });

  test("Critério 4 · Sem título ou sem prazo vejo o aviso do campo e nada aparece no bloco", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Sem prazo");
    await ensureGoal(request, baseURL ?? "", "long"); // 302: sem Objetivo o botão de Ação fica desativado
    await openPdi(page);
    const r = region(page, "long");
    const before = await r.locator(".pdi-act-toggle").count(); // 401: uma seta por Ação

    await r
      .getByRole("button", { name: /^\+ Ação no Objetivo / })
      .first()
      .click();
    await page.getByLabel("Prazo", { exact: true }).fill(dayIn(400));
    await page.getByRole("button", { name: "Adicionar Ação" }).click();
    await expect(page.getByText("Escreva um título para a Ação.")).toBeVisible();

    await page.getByLabel("Ação", { exact: true }).fill(title);
    await page.getByLabel("Prazo", { exact: true }).fill("");
    await page.getByRole("button", { name: "Adicionar Ação" }).click();
    await expect(page.getByText("Escolha o prazo.")).toBeVisible();

    await page.reload();
    await expect(region(page, "long").locator(".pdi-act-toggle")).toHaveCount(before);
    await expect(page.getByText(title)).toHaveCount(0);
  });

  test("Critério 5 · Quando marco uma Ação como Feita, o progresso do bloco muda", async ({
    page,
    request,
    baseURL,
  }) => {
    await apiResetPdi(request, baseURL ?? "");
    const done = unique("Certificação");
    const todo = unique("Projeto open source");
    await apiCreate(request, baseURL ?? "", { term: "long", title: done, dueDate: dayIn(400) });
    await apiCreate(request, baseURL ?? "", { term: "long", title: todo, dueDate: dayIn(500) });
    await openPdi(page);
    const r = region(page, "long");
    await expect(r.getByText("0 de 2 ações feitas (0%)").first()) /* 302: o prazo e o Objetivo mostram a conta */
      .toBeVisible();

    await expandAction(page, done);
    await page
      .getByRole("group", { name: `Situação de ${done}` })
      .getByRole("button", { name: "Feita" })
      .click();

    await expect(r.getByText("1 de 2 ações feitas (50%)").first()) /* 302: o prazo e o Objetivo mostram a conta */
      .toBeVisible();
    await page.reload();
    await expect(
      region(page, "long").getByText("1 de 2 ações feitas (50%)").first(),
    ) /* 302: o prazo e o Objetivo mostram a conta */
      .toBeVisible();
  });

  test("Critério 6 · Quando edito, vejo o valor novo; quando apago e confirmo, a Ação some do bloco", async ({
    page,
    request,
    baseURL,
  }) => {
    const old = unique("Título antigo");
    const fresh = unique("Título novo");
    await apiCreate(request, baseURL ?? "", { term: "medium", title: old, dueDate: dayIn(60) });
    await openPdi(page);

    await actionChoose(page, old, "Editar");
    await page.getByLabel("Ação", { exact: true }).fill(fresh);
    await page.getByRole("button", { name: "Salvar Ação" }).click();
    await expect(card(page, fresh)).toBeVisible();
    await expect(page.getByText(old)).toHaveCount(0);

    await actionChoose(page, fresh, "Excluir");
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(card(page, fresh)).toBeVisible();

    await actionChoose(page, fresh, "Excluir");
    await page.getByRole("alertdialog").getByRole("button", { name: "Apagar" }).click();
    await expect(page.getByText(fresh)).toHaveCount(0);
    await page.reload();
    await expect(page.getByText(fresh)).toHaveCount(0);
  });

  test("Critério 7 · Prazo vencido e não Feita mostra Atrasada; vence hoje e Feita não mostram", async ({
    page,
    request,
    baseURL,
  }) => {
    const late = unique("Venceu ontem");
    const today = unique("Vence hoje");
    const doneLate = unique("Feita com atraso");
    await apiCreate(request, baseURL ?? "", { term: "short", title: late, dueDate: dayIn(-1) });
    await apiCreate(request, baseURL ?? "", { term: "short", title: today, dueDate: dayIn(0) });
    const d = await apiCreate(request, baseURL ?? "", { term: "short", title: doneLate, dueDate: dayIn(-3) });
    const put = await request.put(`/api/pdi/actions/${d.id}`, {
      data: { status: "done" },
      headers: { origin: baseURL ?? "" },
    });
    expect(put.ok()).toBe(true);
    await openPdi(page);
    for (const t of [late, today, doneLate]) await expandAction(page, t);

    await expect(card(page, late).getByText("Atrasada", { exact: true })).toBeVisible();
    await expect(card(page, today).getByText("Atrasada", { exact: true })).toHaveCount(0);
    await expect(card(page, doneLate).getByText("Atrasada", { exact: true })).toHaveCount(0);
  });

  test("Critério 8 · Em tela de celular (390 px) os 3 blocos ficam um embaixo do outro", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openPdi(page);

    let previousBottom = Number.NEGATIVE_INFINITY;
    for (const term of Object.keys(BLOCKS) as Term[]) {
      const box = await region(page, term).boundingBox();
      expect(box, `bloco ${term} sem caixa`).not.toBeNull();
      if (!box) return;
      expect(box.y, `bloco ${term} devia vir embaixo do anterior`).toBeGreaterThanOrEqual(previousBottom - 1);
      previousBottom = box.y + box.height;
    }
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(390);
  });
});
