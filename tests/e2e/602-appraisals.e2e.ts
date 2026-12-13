// Ticket 602 · Tela Avaliações (escrita ANTES do código; contrato em docs/specs/tests/602.md e docs/design/M6.md §5):
// menu "Crescimento > Avaliações", lista (mais recente primeiro), gaveta "Novo registro > Avaliação", editar, excluir,
// Lixeira e restaurar, aviso de ciclo repetido, cartão "Última Avaliação" no Painel (com estado vazio), tema Escuro com
// contraste, teclado/foco e 390 px. O banco do teste é compartilhado: cada teste usa nomes únicos e datas de 2900+
// (ficam no topo da ordem). Capturas em .tmp/tester-602.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const SHOTS = ".tmp/tester-602";
const unique = (l: string) => `${l} ${Math.random().toString(36).slice(2, 7)}`;
const dots = (page: Page, cycle: string) =>
  page.getByRole("button", { name: `Opções da Avaliação ${cycle}`, exact: true });
const menuItem = (page: Page, name: "Editar" | "Excluir") => page.getByRole("menuitem", { name, exact: true });
const row = (page: Page, cycle: string) => page.getByRole("listitem").filter({ hasText: cycle });

async function seed(request: APIRequestContext, baseURL: string, body: Record<string, unknown>) {
  const res = await request.post("/api/appraisals", { data: body, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number; cycle: string };
}
const openDrawer = async (page: Page) => {
  await page.getByRole("button", { name: "Novo registro", exact: true }).click();
  await page.getByRole("button", { name: "Avaliação", exact: true }).click();
  return page.getByRole("dialog");
};
const save = (drawer: ReturnType<Page["getByRole"]>) =>
  drawer.getByRole("button", { name: "Salvar Avaliação", exact: true });

test.describe("602 · Avaliações na tela", () => {
  test("Menu · 'Avaliações' no grupo Crescimento abre a tela, marcada como atual", async ({ page }) => {
    await page.goto("/#painel");
    await page.getByRole("link", { name: "Avaliações", exact: true }).click();
    await expect(page).toHaveURL(/#avaliacoes$/);
    await expect(page.getByRole("heading", { name: "Avaliações" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Avaliações", exact: true })).toHaveAttribute("aria-current", "page");
  });

  test("Estado vazio · 'Nenhuma Avaliação ainda. Use Novo registro para guardar a primeira.'", async ({ page }) => {
    await page.route("**/api/appraisals", (r) =>
      r.request().method() === "GET" ? r.fulfill({ json: [] }) : r.continue(),
    );
    await page.goto("/#avaliacoes");
    await expect(page.getByText("Nenhuma Avaliação ainda. Use Novo registro para guardar a primeira.")).toBeVisible();
  });

  test("Critério 5 · 'Novo registro' tem 5 tipos (702: sem Resultado), Avaliação entre eles, e na tela Avaliações abre já nesse tipo", async ({
    page,
  }) => {
    await page.goto("/#avaliacoes");
    await page.getByRole("button", { name: "Novo registro", exact: true }).click();
    for (const t of ["Entrega", "Feedback", "Curso", "Competência", "Avaliação"]) {
      await expect(page.getByRole("dialog").getByRole("button", { name: t, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("dialog").getByRole("button", { name: "Avaliação", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByLabel("Qual é o ciclo?")).toBeVisible();
  });

  test("Critério 1 · Registra 'Avaliação 2026-S1' com tudo: aparece na lista com período e conceito e persiste ao recarregar", async ({
    page,
  }) => {
    const cycle = unique("Avaliação S1");
    await page.goto("/#avaliacoes");
    const drawer = await openDrawer(page);
    await drawer.getByLabel("Qual é o ciclo?").fill(cycle);
    await drawer.getByLabel("De", { exact: true }).fill("2901-01-01");
    await drawer.getByLabel("Até", { exact: true }).fill("2901-06-30");
    await drawer.getByLabel("Nota ou conceito final").fill("Acima");
    await drawer.getByLabel("Pontos fortes").fill("Entrega com qualidade");
    await drawer.getByLabel("Pontos a melhorar").fill("Delegar mais");
    await drawer.getByLabel("Resumo").fill("Bom semestre no geral");
    await save(drawer).click();
    await expect(drawer).toBeHidden();
    const item = row(page, cycle);
    await expect(item).toContainText("01/01/2901 a 30/06/2901");
    await expect(item).toContainText("Conceito: Acima");
    await expect(item).toContainText("Bom semestre no geral");
    await page.reload();
    await expect(row(page, cycle)).toContainText("Conceito: Acima");
  });

  test("Critério 1 · Só o ciclo é obrigatório: sem conceito nem datas grava; sem ciclo mostra o erro e a gaveta fica aberta", async ({
    page,
  }) => {
    const cycle = unique("Só ciclo");
    await page.goto("/#avaliacoes");
    const drawer = await openDrawer(page);
    await save(drawer).click();
    await expect(drawer.getByText("Escreva o ciclo da Avaliação.")).toBeVisible();
    await expect(drawer).toBeVisible();
    await drawer.getByLabel("Qual é o ciclo?").fill(cycle);
    await save(drawer).click();
    await expect(drawer).toBeHidden();
    await expect(row(page, cycle)).toBeVisible();
  });

  test("Erro · 'Até' antes de 'De' mostra a frase em português e não grava", async ({ page }) => {
    const cycle = unique("Datas trocadas");
    await page.goto("/#avaliacoes");
    const drawer = await openDrawer(page);
    await drawer.getByLabel("Qual é o ciclo?").fill(cycle);
    await drawer.getByLabel("De", { exact: true }).fill("2902-06-30");
    await drawer.getByLabel("Até", { exact: true }).fill("2902-01-01");
    await save(drawer).click();
    await expect(drawer.getByText("A data “Até” vem antes da data “De”.")).toBeVisible();
    await expect(drawer).toBeVisible();
    await drawer
      .getByRole("button", { name: /Cancelar|Fechar/ })
      .first()
      .click();
    await expect(row(page, cycle)).toHaveCount(0);
  });

  test("Critério 2 · Ciclo repetido avisa 'Já existe uma Avaliação com este ciclo.' mas deixa salvar", async ({
    page,
    request,
    baseURL,
  }) => {
    const cycle = unique("Repetida");
    await seed(request, baseURL ?? "", { cycle, periodEnd: "2903-06-30" });
    await page.goto("/#avaliacoes");
    const drawer = await openDrawer(page);
    await drawer.getByLabel("Qual é o ciclo?").fill(cycle);
    await expect(drawer.getByText("Já existe uma Avaliação com este ciclo.")).toBeVisible();
    await save(drawer).click();
    await expect(drawer).toBeHidden();
    await expect(row(page, cycle)).toHaveCount(2);
  });

  test("Ordem · mais recente primeiro (pela data Até), com a contagem 'N Avaliações · da mais recente para a mais antiga'", async ({
    page,
    request,
    baseURL,
  }) => {
    const velha = unique("Ordem velha");
    const nova = unique("Ordem nova");
    await seed(request, baseURL ?? "", { cycle: velha, periodEnd: "2904-01-31" });
    await seed(request, baseURL ?? "", { cycle: nova, periodEnd: "2904-12-31" });
    await page.goto("/#avaliacoes");
    await expect(page.getByText(/^\d+ Avaliações? · da mais recente para a mais antiga$/)).toBeVisible();
    const text = (await page.locator("main").textContent()) ?? "";
    expect(text.indexOf(nova)).toBeGreaterThan(-1);
    expect(text.indexOf(nova)).toBeLessThan(text.indexOf(velha));
  });

  test("Clicar no ciclo abre e recolhe (aria-expanded) Resumo, Pontos fortes e a melhorar; campo vazio não aparece", async ({
    page,
    request,
    baseURL,
  }) => {
    const cycle = unique("Expande");
    await seed(request, baseURL ?? "", {
      cycle,
      periodEnd: "2905-06-30",
      strengths: "Forte completo",
      summary: "Resumo completo",
    });
    await page.goto("/#avaliacoes");
    const toggle = page.getByRole("button", { name: cycle, exact: true });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(row(page, cycle)).toContainText("Pontos fortes");
    await expect(row(page, cycle)).toContainText("Forte completo");
    await expect(row(page, cycle)).not.toContainText("Pontos a melhorar");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  test("Critério 2 · Editar (menu de 3 pontinhos com Editar e Excluir) muda campos, mostra 'Avaliação atualizada.' e persiste", async ({
    page,
    request,
    baseURL,
  }) => {
    const cycle = unique("Editar");
    await seed(request, baseURL ?? "", { cycle, periodEnd: "2906-06-30", grade: "Dentro" });
    await page.goto("/#avaliacoes");
    await dots(page, cycle).click();
    await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(["Editar", "Excluir"]);
    await menuItem(page, "Editar").click();
    const drawer = page.getByRole("dialog");
    await expect(drawer.getByLabel("Qual é o ciclo?")).toHaveValue(cycle);
    await expect(drawer.getByLabel("Nota ou conceito final")).toHaveValue("Dentro");
    const novo = `${cycle} v2`;
    await drawer.getByLabel("Qual é o ciclo?").fill(novo);
    await drawer.getByLabel("Nota ou conceito final").fill("Acima");
    await drawer.getByLabel("Resumo").fill("Resumo novo");
    await save(drawer).click();
    await expect(page.getByText("Avaliação atualizada.")).toBeVisible();
    await expect(row(page, novo)).toContainText("Conceito: Acima");
    await page.reload();
    await expect(row(page, novo)).toContainText("Conceito: Acima");
    await expect(row(page, `${cycle} v2`)).toHaveCount(1);
  });

  test("Critério 3 · Excluir pede confirmação, vai para a Lixeira ('Avaliação') e Restaurar traz de volta", async ({
    page,
    request,
    baseURL,
  }) => {
    const cycle = unique("Lixo");
    await seed(request, baseURL ?? "", { cycle, periodEnd: "2907-06-30", grade: "Acima" });
    await page.goto("/#avaliacoes");
    await dots(page, cycle).click();
    await menuItem(page, "Excluir").click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("Apagar a Avaliação?");
    await expect(confirm).toContainText("vai para a Lixeira por 30 dias");
    await expect(confirm.getByRole("button", { name: "Cancelar" })).toBeFocused();
    await confirm.getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(row(page, cycle)).toHaveCount(0);
    await page.goto("/#lixeira");
    await expect(row(page, cycle)).toContainText("Avaliação");
    await page.getByRole("button", { name: `Restaurar ${cycle}` }).click();
    await expect(page.getByText("Avaliação restaurada.")).toBeVisible();
    await page.goto("/#avaliacoes");
    await expect(row(page, cycle)).toContainText("Conceito: Acima");
  });

  test("Critério 4 · Painel: cartão 'Última Avaliação' com ciclo e conceito, link 'Ver Avaliações →', acima de 'Feedbacks recentes'", async ({
    page,
    request,
    baseURL,
  }) => {
    const cycle = unique("Painel");
    await seed(request, baseURL ?? "", { cycle, periodEnd: "2999-06-30", grade: "Acima" });
    await page.goto("/#painel");
    const card = page
      .locator("section, article, aside")
      .filter({ has: page.getByRole("heading", { name: "Última Avaliação" }) })
      .last();
    await expect(card).toContainText(cycle);
    await expect(card).toContainText("Conceito: Acima");
    const heights = await page.evaluate(() => {
      const y = (t: string) =>
        [...document.querySelectorAll("h2, h3")].find((h) => h.textContent?.trim() === t)?.getBoundingClientRect()
          .top ?? -1;
      return [y("Última Avaliação"), y("Feedbacks recentes")];
    });
    expect(heights[0]).toBeGreaterThan(-1);
    expect(heights[0]).toBeLessThan(heights[1] ?? 0);
    await card.getByRole("link", { name: "Ver Avaliações →" }).click();
    await expect(page).toHaveURL(/#avaliacoes$/);
  });

  test("Critério 4 · Painel sem conceito escreve 'Sem conceito'; sem Avaliação mostra o convite e 'Registrar Avaliação' abre a gaveta", async ({
    page,
  }) => {
    const real = async (route: import("@playwright/test").Route, lastAppraisal: unknown) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, json: { ...(await res.json()), lastAppraisal } });
    };
    await page.route("**/api/dashboard**", (r) => real(r, { cycle: "Ciclo sem nota", grade: null }));
    await page.goto("/#painel");
    await expect(page.getByText("Ciclo sem nota")).toBeVisible();
    await expect(page.getByText("Sem conceito")).toBeVisible();
    await page.unroute("**/api/dashboard**");
    await page.route("**/api/dashboard**", (r) => real(r, null));
    await page.reload(); // goto para a mesma URL não recarrega; sem isso o null simulado não chega
    await expect(page.getByText("Nenhuma Avaliação ainda.", { exact: true })).toBeVisible();
    await expect(page.getByText("Ciclo sem nota")).toHaveCount(0); // prova que o estado mudou de verdade
    await page.getByRole("button", { name: "Registrar Avaliação", exact: true }).click();
    await expect(page.getByRole("dialog").getByLabel("Qual é o ciclo?")).toBeVisible();
  });

  test("Teclado · pontinhos abrem com Enter, Esc devolve o foco; apagar leva o foco a um destino válido; Tab preso na gaveta", async ({
    page,
    request,
    baseURL,
  }) => {
    const a = unique("TecA");
    const b = unique("TecB");
    await seed(request, baseURL ?? "", { cycle: a, periodEnd: "2908-06-30" });
    await seed(request, baseURL ?? "", { cycle: b, periodEnd: "2908-05-30" });
    await page.goto("/#avaliacoes");
    await dots(page, a).focus();
    await page.keyboard.press("Enter");
    await expect(menuItem(page, "Editar")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dots(page, a)).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.getByRole("alertdialog").getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    expect(await page.evaluate(() => document.activeElement?.tagName ?? ""), "o foco não pode cair no body").not.toBe(
      "BODY",
    );

    await dots(page, b).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter"); // Editar
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press("Tab");
      expect(await drawer.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(dots(page, b)).toBeFocused(); // o foco volta a quem abriu
  });

  test("Celular 390 px · sem rolagem lateral na lista, na gaveta e no Painel; ciclo longo quebra linha", async ({
    page,
    request,
    baseURL,
  }) => {
    const cycle = `Avaliação de desempenho semestral com nome muito comprido ${Math.random().toString(36).slice(2, 6)}`;
    await seed(request, baseURL ?? "", {
      cycle,
      periodStart: "2909-01-01",
      periodEnd: "2909-06-30",
      grade: "Acima das expectativas em quase tudo",
      summary: "Texto ".repeat(60),
    });
    await page.setViewportSize({ width: 390, height: 800 });
    const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    await page.goto("/#avaliacoes");
    await expect(row(page, cycle.slice(0, 30))).toBeVisible();
    expect(await noScroll()).toBe(true);
    await page.screenshot({ path: `${SHOTS}/lista-390.png`, fullPage: true });
    const drawer = await openDrawer(page);
    expect(await noScroll()).toBe(true);
    for (const label of ["Qual é o ciclo?", "Resumo"]) {
      const box = await drawer.getByLabel(label).boundingBox();
      expect((box?.x ?? -1) + (box?.width ?? 0)).toBeLessThanOrEqual(390);
    }
    await page.screenshot({ path: `${SHOTS}/gaveta-390.png`, fullPage: true });
    await page.keyboard.press("Escape");
    await page.goto("/#painel");
    expect(await noScroll()).toBe(true);
    await page.screenshot({ path: `${SHOTS}/painel-390.png`, fullPage: true });
  });

  test("Tema Escuro · lista, gaveta, confirmação e cartão do Painel legíveis (contraste mínimo 4,5:1)", async ({
    page,
    request,
    baseURL,
  }) => {
    const cycle = unique("Escuro");
    await seed(request, baseURL ?? "", {
      cycle,
      periodEnd: "2998-06-30",
      grade: "Acima",
      summary: "Resumo no escuro",
      strengths: "Forte",
    });
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    const low: string[] = [];
    const check = async (where: string) => {
      const bad = await page.evaluate(() => {
        const parse = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
        const lum = ([r, g, b]: number[]) =>
          [r, g, b]
            .map((v) => (v ?? 0) / 255)
            .map((s) => (s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4))
            .reduce((acc, v, i) => acc + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
        const bgOf = (el: Element | null): number[] => {
          for (let n = el; n; n = n.parentElement) {
            const col = parse(getComputedStyle(n).backgroundColor);
            if (col.length >= 3 && (col[3] ?? 1) > 0.9) return col;
          }
          return parse(getComputedStyle(document.body).backgroundColor);
        };
        const out: string[] = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let t = walker.nextNode(); t; t = walker.nextNode()) {
          const el = t.parentElement;
          if (!el || !t.textContent?.trim()) continue;
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          if (!r.width || !r.height || cs.visibility === "hidden" || Number(cs.opacity) < 0.5) continue;
          if (el.closest(".sr, [aria-hidden=true]") || el.closest("svg")) continue;
          const fg = parse(cs.color);
          if ((fg[3] ?? 1) < 0.5) continue;
          const [x, y] = [lum(fg), lum(bgOf(el))].sort((p, q) => q - p);
          const ratio = ((x ?? 0) + 0.05) / ((y ?? 0) + 0.05);
          const size = Number.parseFloat(cs.fontSize);
          const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
          if (ratio < (large ? 3 : 4.5)) out.push(`"${t.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}`);
        }
        return out;
      });
      for (const b of bad) low.push(`${where}: ${b}`);
    };
    const shot = async (n: string) => {
      await page.waitForTimeout(350);
      await check(n);
      await page.screenshot({ path: `${SHOTS}/escuro-${n}.png`, fullPage: true });
    };
    await page.goto("/#avaliacoes");
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
    await row(page, cycle).getByRole("button", { name: cycle, exact: true }).click();
    await shot("lista");
    await dots(page, cycle).focus();
    await shot("foco-pontinhos");
    await page.keyboard.press("Enter");
    await shot("menu");
    await menuItem(page, "Editar").click();
    await shot("gaveta");
    await page.getByLabel("Qual é o ciclo?").fill("");
    await save(page.getByRole("dialog")).click();
    await shot("gaveta-erro");
    await page.keyboard.press("Escape");
    await dots(page, cycle).click();
    await menuItem(page, "Excluir").click();
    await shot("confirmacao");
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();
    await page.goto("/#painel");
    await expect(page.getByRole("heading", { name: "Última Avaliação" })).toBeVisible();
    await shot("painel");
    test.info().annotations.push({ type: "contraste", description: low.join(" | ") || "nenhum" });
    expect(low, low.join("\n")).toEqual([]);
  });
});
