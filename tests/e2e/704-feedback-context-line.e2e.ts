// 704 · Feedback: a conversa e a pessoa numa linha só ("1:1 com Tschumi"), na lista e no Painel.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

async function seed(request: APIRequestContext, baseURL: string, data: Record<string, unknown>) {
  const res = await request.post("/api/feedbacks", { data: { date: today, ...data }, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
}
const metaLines = (page: Page, said: string) =>
  page.getByRole("listitem").filter({ hasText: said }).first().locator(".meta").allInnerTexts();

test("Critérios 1 a 3 · '<contexto> com <pessoa>' numa linha; só contexto; só 'de <pessoa>'; sem os dois, nada", async ({
  page,
  request,
  baseURL,
}) => {
  const both = unique("Ambos");
  const onlyContext = unique("Só contexto");
  const onlyGiver = unique("Só pessoa");
  const none = unique("Nenhum");
  await seed(request, baseURL as string, { said: both, giver: "Tschumi", context: "one_on_one" });
  await seed(request, baseURL as string, { said: onlyContext, context: "appraisal" });
  await seed(request, baseURL as string, { said: onlyGiver, giver: "Tschumi" });
  await seed(request, baseURL as string, { said: none });
  await page.goto("/#feedbacks");
  await expect(page.getByRole("listitem").filter({ hasText: none })).toBeVisible();

  const withDate = (lines: string[]) => lines.filter((l) => !/\d{2}\/\d{2}/.test(l));
  expect(withDate(await metaLines(page, both))).toEqual(["1:1 com Tschumi"]);
  expect(withDate(await metaLines(page, onlyContext))).toEqual(["Avaliação"]);
  expect(withDate(await metaLines(page, onlyGiver))).toEqual(["de Tschumi"]);
  expect(withDate(await metaLines(page, none))).toEqual([]);
});

test("Critério 5 · Feedbacks recentes do Painel: '1:1 com Tschumi' numa linha e sem 'de Tschumi'", async ({
  page,
  request,
  baseURL,
}) => {
  const said = unique("Painel 704");
  await seed(request, baseURL as string, { said, giver: "Tschumi", context: "one_on_one", date: "3001-01-01" });
  await page.goto("/#painel");
  const item = page.getByRole("list", { name: "Feedbacks recentes" }).getByRole("listitem").filter({ hasText: said });
  await expect(item.locator(".meta").first()).toHaveText("1:1 com Tschumi");
  await expect(item).not.toContainText("de Tschumi");
});
