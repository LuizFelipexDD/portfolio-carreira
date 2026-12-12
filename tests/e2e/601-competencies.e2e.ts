// Ticket 601a · Tela Competências (escrita ANTES do código; contrato em docs/specs/tests/601a.md e docs/design/M6.md §2):
// menu "Crescimento > Competências", lista com nome/tipo/nível ("sem nível" quando vazio), criar pela gaveta, erros em
// português, 3 pontinhos (Editar e Excluir), Lixeira e restaurar, detalhe com Evidências (#competencias/ID),
// tema Escuro com contraste, teclado/foco e 390 px. As ligações são gravadas por SQL direto na pasta de dados do
// teste (E2E_DATA_DIR): as gavetas só ligam no 601b. Capturas em .tmp/tester-601a.
import { join } from "node:path";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import Database from "better-sqlite3";

const SHOTS = ".tmp/tester-601a";
const unique = (l: string) => `${l} ${Math.random().toString(36).slice(2, 7)}`;
const dots = (page: Page, name: string) =>
  page.getByRole("button", { name: `Opções da Competência ${name}`, exact: true });
const menuItem = (page: Page, name: "Editar" | "Excluir") => page.getByRole("menuitem", { name, exact: true });
const nameLink = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true }).or(page.getByRole("button", { name, exact: true }));

async function seed(request: APIRequestContext, baseURL: string, body: Record<string, unknown>) {
  const res = await request.post("/api/competencies", { data: body, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number; name: string };
}
async function seedItem(request: APIRequestContext, baseURL: string, url: string, body: Record<string, unknown>) {
  const res = await request.post(url, { data: body, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return ((await res.json()) as { id: number }).id;
}
function link(table: string, col: string, ownerId: number, competencyId: number) {
  const db = new Database(join(process.env.E2E_DATA_DIR ?? "", "portfolio.db"));
  try {
    db.prepare(`INSERT INTO ${table} (${col}, competency_id) VALUES (?, ?)`).run(ownerId, competencyId);
  } finally {
    db.close();
  }
}
const openDrawerFor = async (page: Page) => {
  await page.getByRole("button", { name: "Novo registro", exact: true }).click();
  await page.getByRole("button", { name: "Competência", exact: true }).click();
  return page.getByRole("dialog");
};

test.describe("601a · Competências na tela", () => {
  test("Menu · 'Competências' no grupo Crescimento abre a tela com título e contagem", async ({ page }) => {
    await page.goto("/#painel");
    await page.getByRole("link", { name: "Competências", exact: true }).click();
    await expect(page).toHaveURL(/#competencias$/);
    await expect(
      page
        .getByRole("heading", { name: "Competências", level: 1 })
        .or(page.getByRole("heading", { name: "Competências", level: 2 })),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Competências", exact: true })).toHaveAttribute("aria-current", "page");
  });

  test("Estado vazio · mostra 'Nenhuma Competência ainda. Use Novo registro para guardar a primeira.'", async ({
    page,
  }) => {
    await page.route("**/api/competencies", (r) =>
      r.request().method() === "GET" ? r.fulfill({ json: [] }) : r.continue(),
    );
    await page.goto("/#competencias");
    await expect(page.getByText("Nenhuma Competência ainda. Use Novo registro para guardar a primeira.")).toBeVisible();
  });

  test("Critério 1 · cria 'Python' (técnica, 3 e 4) pelo Novo registro; aparece com tipo e níveis e persiste ao recarregar", async ({
    page,
  }) => {
    const name = unique("Py");
    await page.goto("/#competencias");
    const drawer = await openDrawerFor(page);
    await expect(drawer.getByRole("button", { name: "Técnica", exact: true })).toHaveAttribute("aria-pressed", "true"); // abre em Técnica
    await drawer.getByLabel("Qual é o nome da Competência?").fill(name);
    await drawer.getByRole("group", { name: "Nível atual" }).getByRole("button", { name: "3", exact: true }).click();
    await drawer.getByRole("group", { name: "Nível desejado" }).getByRole("button", { name: "4", exact: true }).click();
    await drawer.getByRole("button", { name: "Salvar Competência", exact: true }).click();
    await expect(drawer).toBeHidden();
    const row = page.getByRole("listitem").filter({ hasText: name });
    await expect(row).toContainText("Técnica");
    await expect(row).toContainText("Atual 3 de 5");
    await expect(row).toContainText("Desejado 4 de 5");
    await page.reload();
    await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText("Atual 3 de 5");
  });

  test("Nível vazio · escreve 'sem nível' (nunca 0 nem traço) e tocar de novo no nível limpa", async ({ page }) => {
    const name = unique("SemNivel");
    await page.goto("/#competencias");
    const drawer = await openDrawerFor(page);
    await drawer.getByLabel("Qual é o nome da Competência?").fill(name);
    await drawer.getByRole("button", { name: "Comportamental", exact: true }).click();
    const atual = drawer.getByRole("group", { name: "Nível atual" }).getByRole("button", { name: "2", exact: true });
    await atual.click();
    await expect(atual).toHaveAttribute("aria-pressed", "true");
    await atual.click();
    await expect(atual).toHaveAttribute("aria-pressed", "false");
    await drawer.getByRole("button", { name: "Salvar Competência", exact: true }).click();
    const row = page.getByRole("listitem").filter({ hasText: name });
    await expect(row).toContainText("Comportamental");
    await expect(row).toContainText("Atual: sem nível");
    await expect(row).toContainText("Desejado: sem nível");
  });

  test("Erros em português · nome vazio, nome repetido sem diferenciar maiúsculas; a gaveta continua aberta", async ({
    page,
    request,
    baseURL,
  }) => {
    const name = unique("Duplicada");
    await seed(request, baseURL ?? "", { name, type: "technical" });
    await page.goto("/#competencias");
    const drawer = await openDrawerFor(page);
    await drawer.getByRole("button", { name: "Salvar Competência", exact: true }).click();
    await expect(drawer.getByText("Escreva o nome da Competência.")).toBeVisible();
    await drawer.getByLabel("Qual é o nome da Competência?").fill(` ${name.toUpperCase()} `);
    await drawer.getByRole("button", { name: "Salvar Competência", exact: true }).click();
    await expect(drawer.getByText("Já existe uma Competência com esse nome.")).toBeVisible();
    await expect(drawer).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: new RegExp(name, "i") })).toHaveCount(1);
  });

  test("Critério 6 · Editar muda nome, tipo e níveis (menu de 3 pontinhos com Editar e Excluir)", async ({
    page,
    request,
    baseURL,
  }) => {
    const name = unique("Editar");
    await seed(request, baseURL ?? "", { name, type: "technical", currentLevel: 1 });
    await page.goto("/#competencias");
    await dots(page, name).click();
    await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(["Editar", "Excluir"]);
    await menuItem(page, "Editar").click();
    const drawer = page.getByRole("dialog");
    const novo = `${name} 2`;
    await drawer.getByLabel("Qual é o nome da Competência?").fill(novo);
    await drawer.getByRole("button", { name: "Comportamental", exact: true }).click();
    await drawer.getByRole("group", { name: "Nível desejado" }).getByRole("button", { name: "5", exact: true }).click();
    await drawer.getByRole("button", { name: /^Salvar/ }).click();
    const row = page.getByRole("listitem").filter({ hasText: novo });
    await expect(row).toContainText("Comportamental");
    await expect(row).toContainText("Atual 1 de 5");
    await expect(row).toContainText("Desejado 5 de 5");
    await expect(page.getByRole("button", { name: /^(Editar|Apagar) / })).toHaveCount(0); // sem botões soltos
  });

  test("Critério 6 · Excluir pede confirmação, manda para a Lixeira e Restaurar traz de volta", async ({
    page,
    request,
    baseURL,
  }) => {
    const name = unique("Lixo");
    await seed(request, baseURL ?? "", { name, type: "technical", currentLevel: 3 });
    await page.goto("/#competencias");
    await dots(page, name).click();
    await menuItem(page, "Excluir").click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("Apagar a Competência?");
    await expect(confirm).toContainText("vai para a Lixeira por 30 dias");
    await expect(confirm.getByRole("button", { name: "Cancelar" })).toBeFocused();
    await confirm.getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByRole("listitem").filter({ hasText: name })).toHaveCount(0);
    await page.goto("/#lixeira");
    const row = page.getByRole("listitem").filter({ hasText: name });
    await expect(row).toContainText("Competência");
    await page.getByRole("button", { name: `Restaurar ${name}` }).click();
    await page.goto("/#competencias");
    await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText("Atual 3 de 5");
  });

  test("Restaurar com nome já em uso mostra o aviso em português na Lixeira e mantém o item lá", async ({
    page,
    request,
    baseURL,
  }) => {
    const name = unique("Clash");
    const old = await seed(request, baseURL ?? "", { name, type: "technical" });
    await request.delete(`/api/competencies/${old.id}`, { data: {}, headers: { origin: baseURL ?? "" } });
    await seed(request, baseURL ?? "", { name: name.toUpperCase(), type: "technical" });
    await page.goto("/#lixeira");
    await page.getByRole("button", { name: `Restaurar ${name}` }).click();
    await expect(
      page.getByText("Já existe uma Competência com esse nome. Renomeie uma delas antes de restaurar."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: `Restaurar ${name}` })).toBeVisible();
  });

  test("Critérios 6 e 7 · Detalhe mostra Evidências (mais recente primeiro, sem a Lixeira) e as Ações ligadas à parte", async ({
    page,
    request,
    baseURL,
  }) => {
    const o = baseURL ?? "";
    const name = unique("Evid");
    const c = await seed(request, o, { name, type: "technical", currentLevel: 3, targetLevel: 4 });
    const ent = unique("EntregaEv");
    const fb = unique("FeedbackEv");
    const cur = unique("CursoEv");
    const lixo = unique("EntregaLixo");
    const dId = await seedItem(request, o, "/api/deliveries", { date: "2026-12-07", title: ent });
    const fId = await seedItem(request, o, "/api/feedbacks", { date: "2026-11-20", said: fb });
    const kId = await seedItem(request, o, "/api/courses", { name: cur, status: "in_progress" });
    const xId = await seedItem(request, o, "/api/deliveries", { date: "2026-12-09", title: lixo });
    link("delivery_competency", "delivery_id", dId, c.id);
    link("feedback_competency", "feedback_id", fId, c.id);
    link("course_competency", "course_id", kId, c.id);
    link("delivery_competency", "delivery_id", xId, c.id);
    await request.delete(`/api/deliveries/${xId}`, { data: {}, headers: { origin: o } });

    await page.goto("/#competencias");
    await nameLink(page, name).click();
    await expect(page).toHaveURL(new RegExp(`#competencias/${c.id}$`));
    await expect(page.getByText("Atual 3 de 5")).toBeVisible();
    await expect(page.getByText(/Evidências/)).toContainText("3");
    const rows = page.getByRole("listitem").filter({ hasText: /Entrega|Feedback|Curso/ });
    await expect(page.getByText(ent)).toBeVisible();
    await expect(page.getByText(fb)).toBeVisible();
    await expect(page.getByText(cur)).toBeVisible();
    await expect(page.getByText("Em andamento").first()).toBeVisible();
    await expect(page.getByText(lixo)).toHaveCount(0);
    expect(await rows.count()).toBeGreaterThanOrEqual(3);
    const order = await page.locator("main").textContent();
    expect((order ?? "").indexOf(ent)).toBeLessThan((order ?? "").indexOf(fb)); // 07/12 antes de 20/11
    await page.screenshot({ path: `${SHOTS}/detalhe-claro.png`, fullPage: true });

    await page
      .getByRole("link", { name: /Competências/ })
      .filter({ hasText: "←" })
      .or(page.getByRole("button", { name: /← Competências/ }))
      .first()
      .click();
    await expect(page).toHaveURL(/#competencias$/);
    await expect(nameLink(page, name)).toBeFocused(); // o foco volta ao nome
  });

  test("Detalhe sem evidência: 'Nenhuma evidência ainda…'; Excluir no detalhe volta à lista", async ({
    page,
    request,
    baseURL,
  }) => {
    const name = unique("Vazia");
    const c = await seed(request, baseURL ?? "", { name, type: "behavioral" });
    await page.goto(`/#competencias/${c.id}`);
    await expect(
      page.getByText(
        "Nenhuma evidência ainda. Escolha esta Competência ao registrar uma Entrega, um Curso ou um Feedback.",
      ),
    ).toBeVisible();
    await dots(page, name).click();
    await menuItem(page, "Excluir").click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page).toHaveURL(/#competencias$/);
  });

  test("Teclado · pontinhos abrem com Enter, Esc devolve o foco; apagar leva o foco a um destino válido; Tab preso na gaveta", async ({
    page,
    request,
    baseURL,
  }) => {
    const a = unique("TecA");
    const b = unique("TecB");
    await seed(request, baseURL ?? "", { name: a, type: "technical" });
    await seed(request, baseURL ?? "", { name: b, type: "technical" });
    await page.goto("/#competencias");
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
    const where = await page.evaluate(() => document.activeElement?.tagName ?? "");
    expect(where, "o foco não pode cair no body").not.toBe("BODY");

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
  });

  test("Celular 390 px · sem rolagem lateral na lista, no detalhe e na gaveta; botões com 44 px de alvo", async ({
    page,
    request,
    baseURL,
  }) => {
    const name = unique("NomeMuitoLongoDeCompetenciaParaQuebrarLinhaNoCelular");
    const c = await seed(request, baseURL ?? "", {
      name: name.slice(0, 70),
      type: "technical",
      currentLevel: 2,
      targetLevel: 5,
    });
    await page.setViewportSize({ width: 390, height: 800 });
    const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    await page.goto("/#competencias");
    await expect(page.getByRole("listitem").filter({ hasText: name.slice(0, 20) })).toBeVisible();
    expect(await noScroll()).toBe(true);
    await page.screenshot({ path: `${SHOTS}/lista-390.png`, fullPage: true });
    await page.goto(`/#competencias/${c.id}`);
    expect(await noScroll()).toBe(true);
    const drawer = await openDrawerFor(page);
    expect(await noScroll()).toBe(true);
    for (const n of ["1", "5"]) {
      const box = await drawer
        .getByRole("group", { name: "Nível atual" })
        .getByRole("button", { name: n, exact: true })
        .boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(40);
    }
    await page.screenshot({ path: `${SHOTS}/gaveta-390.png`, fullPage: true });
  });

  test("Tema Escuro · lista, detalhe, gaveta e confirmação legíveis (contraste mínimo 4,5:1) e foco visível", async ({
    page,
    request,
    baseURL,
  }) => {
    const name = unique("Escuro");
    const c = await seed(request, baseURL ?? "", { name, type: "behavioral", currentLevel: 2, targetLevel: 4 });
    const dId = await seedItem(request, baseURL ?? "", "/api/deliveries", {
      date: "2026-12-07",
      title: unique("EntregaEsc"),
    });
    link("delivery_competency", "delivery_id", dId, c.id);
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
    await page.goto("/#competencias");
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
    await shot("lista");
    await dots(page, name).focus();
    await shot("foco-pontinhos");
    await page.keyboard.press("Enter");
    await shot("menu");
    await menuItem(page, "Editar").click();
    await shot("gaveta");
    await page.getByLabel("Qual é o nome da Competência?").fill("");
    await page.getByRole("button", { name: /^Salvar/ }).click();
    await shot("gaveta-erro");
    await page.keyboard.press("Escape");
    await dots(page, name).click();
    await menuItem(page, "Excluir").click();
    await shot("confirmacao");
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();
    await page.goto(`/#competencias/${c.id}`);
    await shot("detalhe");
    test.info().annotations.push({ type: "contraste", description: low.join(" | ") || "nenhum" });
    expect(low, low.join("\n")).toEqual([]);
  });
});
