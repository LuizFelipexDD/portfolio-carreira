// Ticket 301 · Testes do Tester: casos que o teste do FullStack não cobre (restaurar da Lixeira,
// espaço, X, Tab preso, todos os formulários com legenda, nome acessível exato).
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { actionChoose, allActions, postAction } from "./pdi-compat.ts";

const TZ = "America/Sao_Paulo";
const dayIn = (d: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + d * 86_400_000));
const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const SHORT = "Curto prazo · até 6 meses";

async function resetPdi(request: APIRequestContext, baseURL: string) {
  for (const a of await allActions(request)) {
    // 302: Ações de todos os Objetivos
    expect((await request.delete(`/api/pdi/actions/${a.id}`, { data: {}, headers: { origin: baseURL } })).ok()).toBe(
      true,
    );
  }
}

async function openWithoutWindowFocus(page: Page) {
  await page.addInitScript(() => {
    addEventListener("focus", (e) => e.stopImmediatePropagation(), true);
  });
  await page.goto("/");
}

const pdiCounter = (page: Page) => page.getByRole("group", { name: /Progresso do PDI/ });
const todo = (page: Page) => page.getByRole("region", { name: "O que fazer" });
const goTo = (page: Page, name: string) => page.getByRole("link", { name, exact: true }).click();
const rec = (page: Page) => page.getByRole("button", { name: "Novo registro", exact: true });

test("301 Tester · Apagar no PDI e restaurar na Lixeira atualizam o Painel sem foco da janela", async ({
  page,
  request,
  baseURL,
}) => {
  await resetPdi(request, baseURL ?? "");
  const title = unique("Restaurável");
  const res = await postAction(request, baseURL ?? "", {
    term: "short",
    title,
    dueDate: dayIn(10),
  }) /* 302: via Objetivo */;
  expect(res.status()).toBe(201);
  await openWithoutWindowFocus(page);
  await expect(pdiCounter(page)).toContainText("0 de 1 ação");

  await goTo(page, "PDI");
  await actionChoose(page.getByRole("region", { name: SHORT }), title, "Excluir"); // 401: menu de 3 pontinhos
  await page.getByRole("alertdialog").getByRole("button", { name: "Apagar", exact: true }).click();
  await expect(page.getByText("Ação apagada.")).toBeVisible();
  await goTo(page, "Painel");
  await expect(todo(page).getByText(title)).toHaveCount(0);

  await page.evaluate(() => {
    location.hash = "#lixeira";
  });
  await page.getByRole("button", { name: `Restaurar ${title}`, exact: true }).click();
  await goTo(page, "Painel");
  await expect(todo(page).getByText(title)).toBeVisible();
  await expect(pdiCounter(page)).toContainText("0 de 1 ação");
});

test("301 Tester · Novo registro: nome acessível exato, abre com espaço, X devolve o foco, Tab preso (só gaveta ou body, página atrás inert)", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Registrar(?! Avaliação)/ })).toHaveCount(0); // "Registrar Avaliação" é o botão do cartão vazio do Painel (602)
  await expect(rec(page)).toHaveAccessibleName("Novo registro");

  await rec(page).focus();
  await page.keyboard.press("Space");
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => {
        const a = document.activeElement;
        return a === document.body || !!a?.closest('[role="dialog"]');
      }),
    ).toBe(true);
  }
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(
      await page.evaluate(() => {
        const a = document.activeElement;
        return a === document.body || !!a?.closest('[role="dialog"]');
      }),
    ).toBe(true);
  }
  await drawer.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(rec(page)).toBeFocused();
});

for (const hash of ["cursos", "feedbacks", "painel"]) {
  // 702: #resultados agora abre Entregas
  test(`301 Tester · Formulário de ${hash}: legendas mantêm cor e espaço com o campo de cima em foco`, async ({
    page,
  }) => {
    await page.goto(`/#${hash}`);
    await rec(page).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const legends = dialog.locator("legend.q");
    const n = await legends.count();
    for (let i = 0; i < n; i++) {
      const legend = legends.nth(i);
      const color = () => legend.evaluate((e) => getComputedStyle(e).color);
      const before = await color();
      // Campo imediatamente antes da legenda, no fluxo do documento.
      const focused = await legend.evaluate((lg) => {
        const all = [
          ...document.querySelectorAll('[role="dialog"] input, [role="dialog"] textarea, [role="dialog"] select'),
        ];
        const prev = all.filter((el) => lg.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING).pop() as
          | HTMLElement
          | undefined;
        if (!prev || prev.closest("fieldset") === lg.parentElement) return null;
        prev.focus();
        const r = prev.getBoundingClientRect();
        return { bottom: r.bottom, legendTop: lg.getBoundingClientRect().top };
      });
      if (!focused) continue;
      expect(await color()).toBe(before);
      expect(focused.legendTop).toBeGreaterThanOrEqual(focused.bottom + 6);
    }
  });
}
