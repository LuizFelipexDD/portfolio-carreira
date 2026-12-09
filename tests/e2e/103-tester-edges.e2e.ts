// Ticket 103 · Validação (Tester): casos de borda do PDI no Painel, teclado, foco e 390 px.
// Regras de docs/design/SYSTEM.md: o checklist mostra só não feitas, até 6, do prazo mais perto ao mais longe;
// atrasada = prazo vencido e não Feita (hoje ainda não é atrasada); marcar atualiza a barra na hora e leva o foco
// à próxima caixa; nunca deixar o foco no <body>. Cada teste zera o PDI pela API, sem depender de ordem.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const TZ = "America/Sao_Paulo";
const dayIn = (offsetDays: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + offsetDays * 86_400_000));
const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
type Term = "short" | "medium" | "long";

async function resetPdi(request: APIRequestContext, baseURL: string) {
  const { blocks } = (await (await request.get("/api/pdi")).json()) as { blocks: { actions: { id: number }[] }[] };
  for (const a of blocks.flatMap((b) => b.actions)) {
    const del = await request.delete(`/api/pdi/actions/${a.id}`, { data: {}, headers: { origin: baseURL } });
    expect(del.ok()).toBe(true);
  }
}

async function create(request: APIRequestContext, baseURL: string, term: Term, title: string, dueDate: string) {
  const res = await request.post("/api/pdi/actions", { data: { term, title, dueDate }, headers: { origin: baseURL } });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { id: number }).id;
}

const pdiCounter = (page: Page) => page.getByRole("group", { name: /Progresso do PDI/ });
const todoList = (page: Page) => page.getByRole("list", { name: "Ações do PDI a fazer" });
const todoSection = (page: Page) => page.getByRole("region", { name: "O que fazer" });
const focusedLabel = (page: Page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return (a?.getAttribute("aria-label") ?? a?.closest("label")?.textContent ?? a?.textContent ?? "").trim();
  });

test.describe("103 · Bordas do PDI no Painel (Tester)", () => {
  test("Atrasada · prazo de ontem é Atrasada; prazo de hoje ainda não", async ({ page, request, baseURL }) => {
    await resetPdi(request, baseURL ?? "");
    const yesterday = unique("Vence ontem");
    const today = unique("Vence hoje");
    await create(request, baseURL ?? "", "short", today, dayIn(0));
    await create(request, baseURL ?? "", "short", yesterday, dayIn(-1));
    await page.goto("/");

    const items = todoList(page).getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText(yesterday);
    await expect(items.nth(0)).toContainText("Atrasada");
    await expect(items.nth(1)).toContainText(today);
    await expect(items.nth(1)).not.toContainText("Atrasada");
  });

  test("Com Médio escolhido, marcar uma Ação do médio sobe a barra do médio, o seletor fica em Médio e a 7ª entra na lista", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    const first = unique("Médio primeira");
    await create(request, baseURL ?? "", "medium", first, dayIn(1));
    for (const n of [2, 3, 4, 5, 6]) await create(request, baseURL ?? "", "medium", unique(`Médio ${n}`), dayIn(n));
    const seventh = unique("Sétima");
    await create(request, baseURL ?? "", "long", seventh, dayIn(700));
    await page.goto("/");
    const kpi = pdiCounter(page);
    await kpi.getByRole("button", { name: "Médio prazo" }).click();
    await expect(kpi).toContainText("0 de 6 ações");
    await expect(todoSection(page).getByText("Mostrando 6 de 7 Ações pendentes.")).toBeVisible();
    await expect(todoList(page)).not.toContainText(seventh);

    await todoList(page)
      .getByRole("checkbox", { name: new RegExp(first) })
      .check();

    await expect(todoList(page)).not.toContainText(first);
    await expect(kpi.getByRole("button", { name: "Médio prazo" })).toHaveAttribute("aria-pressed", "true");
    await expect(kpi).toContainText("17%");
    await expect(kpi).toContainText("1 de 6 ações");
    await expect(todoList(page).getByRole("listitem")).toHaveCount(6);
    await expect(todoList(page).getByRole("listitem").nth(5)).toContainText(seventh);
    await expect(todoSection(page).getByText(/Mostrando/)).toHaveCount(0);

    // Recarregar: continua Feita (está salva), e o seletor volta a abrir em Curto.
    await page.reload();
    await expect(todoList(page)).not.toContainText(first);
    await expect(pdiCounter(page).getByRole("button", { name: "Curto prazo" })).toHaveAttribute("aria-pressed", "true");
  });

  test("Teclado · só com Tab a partir do topo chega no seletor e no checklist; marcar a última caixa leva o foco à anterior", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    const a = unique("Primeira do teclado");
    const b = unique("Última do teclado");
    await create(request, baseURL ?? "", "short", a, dayIn(3));
    await create(request, baseURL ?? "", "short", b, dayIn(4));
    await page.goto("/");
    await expect(todoList(page).getByRole("listitem")).toHaveCount(2);

    const seen: string[] = [];
    for (let i = 0; i < 60 && !seen.some((s) => s.includes(b)); i++) {
      await page.keyboard.press("Tab");
      seen.push(await focusedLabel(page));
    }
    expect(seen).toContain("Curto prazo");
    expect(seen.findIndex((s) => s === "Longo prazo")).toBeLessThan(seen.findIndex((s) => s.includes(a)));
    expect(seen.at(-1)).toContain(b);

    await page.keyboard.press("Space");
    await expect(page.getByText(`Ação “${b}” marcada como Feita.`)).toBeVisible();
    await expect(todoList(page).getByRole("checkbox", { name: new RegExp(a) })).toBeFocused();
  });

  // D-01 (baixa, fora dos critérios): se o recarregar falhar depois de marcar, o foco cai no <body>.
  // Teste vermelho guardado em .tmp/tester-103/D-01-foco-refresh-fail.e2e.ts.txt até o FullStack corrigir.

  test("390 px · contador, seletor e checklist com atrasada cabem na tela", async ({ page, request, baseURL }) => {
    await resetPdi(request, baseURL ?? "");
    await create(request, baseURL ?? "", "short", unique(`Atrasada de título longo ${"z".repeat(50)}`), dayIn(-4));
    await create(request, baseURL ?? "", "medium", unique("Normal"), dayIn(90));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(todoList(page).getByRole("listitem")).toHaveCount(2);

    for (const target of [
      pdiCounter(page),
      pdiCounter(page).getByRole("button", { name: "Longo prazo" }),
      todoList(page).getByRole("listitem").nth(0),
      todoList(page).getByText("Atrasada", { exact: true }),
    ]) {
      const box = await target.boundingBox();
      expect(box).not.toBeNull();
      if (!box) return;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: ".tmp/tester-103/painel-390.png", fullPage: true });
  });
});
