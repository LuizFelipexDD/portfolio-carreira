// Ticket 403 · Bordas do Tester. Usa anos isolados (2190 e 2191), sem outros dados, para conferir contagens exatas:
// os 4 tipos no mesmo mês, 1º e último dia (sem escorregar de mês pelo fuso), virada de ano, Curso em andamento,
// Lixeira e restaurar, ano sem dados, teclado (Enter/Espaço), apagar atualiza sozinho e Feedback sem "quem deu".
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const Y = 2190;
const EMPTY = 2191;
const unique = (l: string) => `${l} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
type Month = { month: number; total: number; deliveries: number; outcomes: number; feedbacks: number; courses: number };

let origin = "";
async function post(request: APIRequestContext, path: string, data: unknown) {
  const res = await request.post(path, { data, headers: { origin } });
  expect(res.status(), await res.text()).toBe(201);
  return ((await res.json()) as { id: number }).id;
}
async function del(request: APIRequestContext, path: string) {
  expect((await request.delete(path, { data: {}, headers: { origin } })).ok()).toBe(true);
}
async function restore(request: APIRequestContext, kind: string, id: number) {
  expect((await request.post(`/api/trash/${kind}/${id}/restore`, { data: {}, headers: { origin } })).status()).toBe(
    204,
  );
}
async function months(request: APIRequestContext, year: number): Promise<Month[]> {
  return ((await (await request.get(`/api/dashboard?year=${year}`)).json()) as { months: Month[] }).months;
}
const block = (page: Page, m: number) => page.locator(".months > button").nth(m - 1);
async function goToYear(page: Page, year: number) {
  await page.goto("/");
  await expect(page.locator(".months > button")).toHaveCount(12);
  const shown = page.getByRole("group", { name: "Ano", exact: true }).locator("strong");
  const now = Number(await shown.textContent());
  const step = page.getByRole("button", { name: year > now ? "Próximo ano" : "Ano anterior", exact: true });
  for (let i = 0; i < Math.abs(year - now); i++) await step.click();
  await expect(shown).toHaveText(String(year));
}

// Os testes deste arquivo dividem o ano 2190: rodam em série, e cada um limpa o que criou.
test.describe.configure({ mode: "serial" });

test.beforeEach(({ baseURL }) => {
  origin = baseURL ?? "";
});

test.describe("403 · Tester", () => {
  test("4 tipos no mesmo mês, 1º e último dia, virada de ano, Curso em andamento; Lixeira e restaurar", async ({
    request,
  }) => {
    const base = await months(request, Y);
    const d1 = await post(request, "/api/deliveries", { date: `${Y}-03-01`, title: unique("E 1º dia") });
    const d2 = await post(request, "/api/deliveries", { date: `${Y}-03-31`, title: unique("E último dia") });
    const o = await post(request, "/api/outcomes", { date: `${Y}-03-15`, description: unique("R"), deliveryIds: [d1] });
    const f = await post(request, "/api/feedbacks", { date: `${Y}-03-31`, type: "praise", said: unique("F") });
    const c = await post(request, "/api/courses", {
      name: unique("C"),
      status: "completed",
      completedOn: `${Y}-03-01`,
    });
    await post(request, "/api/courses", { name: unique("C andamento"), status: "in_progress" });
    const dec = await post(request, "/api/deliveries", { date: `${Y}-12-31`, title: unique("E 31/12") });
    const jan = await post(request, "/api/deliveries", { date: `${Y + 1}-01-01`, title: unique("E 01/01") });

    const m = await months(request, Y);
    const mar = m[2];
    const b = base[2];
    expect(mar?.deliveries).toBe((b?.deliveries ?? 0) + 2);
    expect(mar?.outcomes).toBe((b?.outcomes ?? 0) + 1);
    expect(mar?.feedbacks).toBe((b?.feedbacks ?? 0) + 1);
    expect(mar?.courses).toBe((b?.courses ?? 0) + 1);
    expect(mar?.total).toBe((b?.total ?? 0) + 5);
    expect(m[1]?.total).toBe(base[1]?.total);
    expect(m[3]?.total).toBe(base[3]?.total);
    expect(m[11]?.total).toBe((base[11]?.total ?? 0) + 1);
    expect(m[0]?.total).toBe(base[0]?.total);
    expect((await months(request, Y + 1))[0]?.total).toBeGreaterThanOrEqual(1);

    await del(request, `/api/feedbacks/${f}`);
    await del(request, `/api/courses/${c}`);
    const trashed = (await months(request, Y))[2];
    expect(trashed?.feedbacks).toBe(b?.feedbacks);
    expect(trashed?.courses).toBe(b?.courses);
    expect(trashed?.total).toBe((b?.total ?? 0) + 3);
    await restore(request, "feedback", f);
    await restore(request, "course", c);
    expect((await months(request, Y))[2]?.total).toBe((b?.total ?? 0) + 5);

    for (const id of [d2, dec, jan]) await del(request, `/api/deliveries/${id}`);
    await del(request, `/api/outcomes/${o}`);
    await del(request, `/api/deliveries/${d1}`);
    await del(request, `/api/feedbacks/${f}`);
    await del(request, `/api/courses/${c}`);
  });

  test("Ano sem dados: 12 blocos com 0 registros, nenhum mês atual, detalhe vazio", async ({ page, request }) => {
    expect((await months(request, EMPTY)).every((x) => x.total === 0)).toBe(true);
    await goToYear(page, EMPTY);
    for (let m = 1; m <= 12; m++) await expect(block(page, m).locator(".tot")).toHaveText("0 registros");
    await expect(page.locator(".months > button.now")).toHaveCount(0);
    await block(page, 7).click();
    await expect(block(page, 7)).toHaveAttribute("aria-pressed", "true");
  });

  test("Teclado: Tab chega aos blocos, Enter abre, Espaço fecha; trocar de ano fecha o mês", async ({ page }) => {
    await goToYear(page, EMPTY);
    const jun = block(page, 6);
    await jun.focus();
    await page.keyboard.press("Enter");
    await expect(jun).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Space");
    await expect(jun).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Tab");
    await expect(block(page, 7)).toBeFocused();
    await page.keyboard.press("Space");
    await expect(block(page, 7)).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Ano anterior", exact: true }).click();
    await expect(page.locator('.months > button[aria-pressed="true"]')).toHaveCount(0);
  });

  test("Apagar na tela de Entregas e voltar: o mês aberto já não mostra a Entrega", async ({ page, request }) => {
    const title = unique("Some do mês");
    const id = await post(request, "/api/deliveries", { date: `${Y}-05-10`, title });
    await goToYear(page, Y);
    await block(page, 5).click();
    await expect(page.locator(".detail").getByText(title, { exact: true })).toBeVisible();
    await del(request, `/api/deliveries/${id}`);
    await page.evaluate(() => {
      location.hash = "#entregas";
    });
    await page.evaluate(() => {
      location.hash = "";
    });
    await expect(page.locator(".detail").getByText(title, { exact: true })).toHaveCount(0);
  });

  test("Feedback recente sem 'quem deu' aparece com etiqueta e texto, sem 'de' vazio", async ({ page, request }) => {
    const said = unique("Sem autor");
    const id = await post(request, "/api/feedbacks", { date: "2999-12-31", type: "improvement", said });
    await page.goto("/");
    const recent = page.getByRole("region", { name: "Feedbacks recentes", exact: true });
    const item = recent.getByRole("listitem").filter({ hasText: said });
    await expect(item).toBeVisible();
    await expect(item).toContainText("Ponto de melhoria");
    await expect(item).not.toContainText(/\bde\s*$|null|undefined/);
    await del(request, `/api/feedbacks/${id}`);
    await page.reload();
    await expect(recent.getByText(said)).toHaveCount(0);
  });
});
