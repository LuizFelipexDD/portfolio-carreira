// Ticket 203 · Reconferência do retrabalho 1 (Tester). Regressões dos achados dos Reviewers 202/203 e do A-02 do 202:
// 1) a frase "ligada a N Resultados" já está na confirmação no instante em que ela abre (contagem lenta de propósito);
// 2) o título do grupo de Cursos aparece "Em andamento" (sem maiúscula no "a"), como o usuário vê;
// 3) o aviso de falha ao recarregar também fala dos números do topo.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { postAction } from "./pdi-compat.ts";
import { choose, chooseByKeyboard } from "./records-menu.ts";

const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const unique = (label: string) => `${Math.random().toString(36).slice(2, 8)} ${label}`.slice(0, 26);

async function post(request: APIRequestContext, baseURL: string, path: string, data: unknown) {
  const res = await request.post(path, { data, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number };
}
async function openCourses(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Cursos", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cursos", exact: true })).toBeVisible();
}

test.describe("203 · Reconferência 1 · Tester", () => {
  test("Aviso da exclusão · com a contagem lenta, a confirmação já abre com 'ligada a 2 Resultados'", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Entrega muito ligada");
    const d = await post(request, baseURL ?? "", "/api/deliveries", { date: today, title });
    for (const n of [1, 2])
      await post(request, baseURL ?? "", "/api/outcomes", {
        date: today,
        description: `R${n} ${title}`,
        deliveryIds: [d.id],
      });
    await page.route("**/api/outcomes/count**", async (route) => {
      await new Promise((s) => setTimeout(s, 1500));
      await route.continue();
    });
    await page.goto("/");
    await page.getByRole("link", { name: "Entregas", exact: true }).click();
    await choose(page, "Entrega", title, "Excluir");
    const confirm = page.getByRole("alertdialog");
    await confirm.waitFor({ state: "visible", timeout: 10_000 });
    // Lido no mesmo instante em que abre: sem esperar a frase chegar depois.
    expect(await confirm.textContent()).toContain(
      "Ela está ligada a 2 Resultados; eles continuam, sem mostrar esta Entrega.",
    );
    await confirm.getByRole("button", { name: "Cancelar" }).click();
  });

  test("D-01 · Enter e Tab logo em seguida, com a contagem lenta: o Tab cai dentro da confirmação", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Teclado rápido");
    await post(request, baseURL ?? "", "/api/deliveries", { date: today, title });
    await page.route("**/api/outcomes/count**", async (route) => {
      await new Promise((s) => setTimeout(s, 600));
      await route.continue();
    });
    await page.goto("/");
    await page.getByRole("link", { name: "Entregas", exact: true }).click();
    await chooseByKeyboard(page, "Entrega", title, "Excluir");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("alertdialog").getByRole("button", { name: "Apagar", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
  });

  test("A-02 do 202 · grupo de Cursos aparece 'Em andamento' na tela", async ({ page, request, baseURL }) => {
    await post(request, baseURL ?? "", "/api/courses", { name: unique("Curso em curso"), status: "in_progress" });
    await openCourses(page);
    const shown = await page
      .getByText(/^em andamento$/i)
      .first()
      // biome-ignore lint/performance/useDomNodeTextContent: o teste confere o que o usuário vê; só innerText aplica o text-transform do CSS.
      .innerText();
    expect(shown).toBe("Em andamento");
  });

  test("Aviso de recarregar do Painel · fala que os números do topo podem estar desatualizados", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Ação do aviso");
    const res = await postAction(request, baseURL ?? "", {
      term: "short",
      title,
      dueDate: today,
    }) /* 302: via Objetivo */;
    expect(res.status()).toBe(201);
    await page.goto("/");
    await page.route("**/api/dashboard*", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
        : route.continue(),
    );
    await page
      .getByRole("list", { name: "Ações do PDI a fazer", exact: true })
      .getByRole("checkbox", { name: new RegExp(title) })
      .check();
    await expect(
      page.getByRole("alert").filter({ hasText: "Os números do topo podem estar desatualizados." }),
    ).toBeVisible();
  });
});
