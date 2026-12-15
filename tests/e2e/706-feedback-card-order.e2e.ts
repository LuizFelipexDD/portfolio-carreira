// 706 · Card de Feedback: tipo, título, conversa (704), data; depois o dito e as Competências, na lista e no Painel.
// A ordem completa (critérios 1, 2, 4 e 5) está nos testes do 701; aqui, o critério 3: a linha que falta some e a ordem se mantém.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { orderProblems, textSpots, usesCssReorder } from "./feedback-order.ts";

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const DATE = /\d{2}\/\d{2}/;

async function seed(request: APIRequestContext, baseURL: string, data: Record<string, unknown>) {
  const res = await request.post("/api/feedbacks", { data: { date: today, ...data }, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
}
const listRow = (page: Page, said: string) => page.getByRole("listitem").filter({ hasText: said });
const panelRow = (page: Page, said: string) =>
  page.getByRole("list", { name: "Feedbacks recentes" }).getByRole("listitem").filter({ hasText: said });

test("Critério 3 · Sem a linha da conversa, a data vem logo depois do título, na lista e no Painel", async ({
  page,
  request,
  baseURL,
}) => {
  const said = unique("Sem conversa 706");
  const title = unique("Título 706");
  const skill = unique("Clareza");
  await seed(request, baseURL as string, {
    said,
    title,
    type: "improvement",
    competencies: [skill],
    date: "3002-01-01", // no topo dos 5 recentes do Painel, depois das datas 2999-3001 de outros testes
  });

  await page.goto("/#feedbacks");
  const item = listRow(page, said);
  await expect(item).toBeVisible();
  expect(orderProblems(await textSpots(item), ["Ponto de melhoria", title, DATE, said, skill])).toEqual([]);
  expect(await usesCssReorder(item)).toEqual([]);

  await page.goto("/#painel");
  const recent = panelRow(page, said);
  await expect(recent).toBeVisible();
  expect(orderProblems(await textSpots(recent), ["Ponto de melhoria", title, DATE, said])).toEqual([]);
  expect(await usesCssReorder(recent)).toEqual([]);
});

test("Critério 3 · Sem título e sem conversa, a data vem logo depois do tipo; só a pessoa ('de ...') fica antes da data", async ({
  page,
  request,
  baseURL,
}) => {
  const bare = unique("Sem nada 706");
  const onlyWho = unique("So pessoa 706");
  const who = unique("Zeca");
  const skill = unique("Foco");
  await seed(request, baseURL as string, { said: bare, type: "praise", competencies: [skill], date: "3002-01-03" });
  await seed(request, baseURL as string, { said: onlyWho, type: "praise", giver: who, date: "3002-01-02" });

  await page.goto("/#feedbacks");
  const item = listRow(page, bare);
  await expect(item).toBeVisible();
  expect(orderProblems(await textSpots(item), ["Elogio", DATE, bare, skill])).toEqual([]);
  expect((await textSpots(item)).map((s) => s.text).slice(0, 2)).toEqual(["Elogio", expect.stringMatching(DATE)]);
  const withWho = listRow(page, onlyWho);
  expect(orderProblems(await textSpots(withWho), ["Elogio", `de ${who}`, DATE, onlyWho])).toEqual([]);

  await page.goto("/#painel");
  const recent = panelRow(page, bare);
  await expect(recent).toBeVisible();
  expect(orderProblems(await textSpots(recent), ["Elogio", DATE, bare])).toEqual([]);
  expect((await textSpots(recent)).map((s) => s.text).slice(0, 2)).toEqual(["Elogio", expect.stringMatching(DATE)]);
  expect(orderProblems(await textSpots(panelRow(page, onlyWho)), ["Elogio", `de ${who}`, DATE, onlyWho])).toEqual([]);
});
