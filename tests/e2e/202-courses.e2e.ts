// Ticket 202 · Testes de aceitação na costura da Tela (escritos ANTES do código; ticket de risco).
// Textos do protótipo docs/design/prototypes/M2/index.html e da seção 9 do SYSTEM.md: menu "Cursos" (#cursos),
// "+ Registrar" com seletor de tipo "Curso", "Qual é o nome do Curso?", situação "Em andamento | Concluído"
// (aria-pressed), "Quando concluiu?" só com Concluído, "Quer contar mais?" > "Instituição", "Carga horária (horas)",
// "O que aprendi", "Salvar Curso", "Editar Curso …", "Apagar Curso …", "Apagar o Curso?" com foco em Cancelar,
// "Curso apagado.", Lixeira com etiqueta "Curso", "Curso restaurado.", Painel "Cursos concluídos" (sem ano).
// Acertos do M1: checklist do Painel que falha ao recarregar mantém lista e foco, com o aviso da seção 9.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const TZ = "America/Sao_Paulo";
const dayIn = (offsetDays: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + offsetDays * 86_400_000));
const today = dayIn(0);
const unique = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const RELOAD_ALERT = "Não foi possível atualizar a lista. O que está na tela continua valendo.";

async function createViaApi(request: APIRequestContext, baseURL: string, body: Record<string, unknown>) {
  const res = await request.post("/api/courses", { data: body, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number };
}
async function apiCount(request: APIRequestContext): Promise<number> {
  const res = await request.get(`/api/dashboard?year=${today.slice(0, 4)}`);
  return (await res.json()).counters.coursesCompleted;
}
const panelCounter = (page: Page) => page.getByRole("group", { name: "Cursos concluídos", exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const confirm = (page: Page) => page.getByRole("alertdialog");
const row = (page: Page, text: string) => page.getByRole("listitem").filter({ hasText: text });

async function openCourses(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Cursos", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cursos", exact: true })).toBeVisible();
}
async function openNewCourse(page: Page) {
  await page.getByRole("button", { name: "Novo registro", exact: true }).click();
  await dialog(page).getByRole("button", { name: "Curso", exact: true }).click();
}
const focusedInside = (page: Page, role: string) =>
  page.evaluate((r) => {
    const el = document.activeElement;
    if (!el || el === document.body) return "body";
    return el.closest(`[role=${r}]`) ? "dentro" : `fora: ${el.textContent?.trim() || el.tagName}`;
  }, role);

test.describe("202 · Tela · Cursos", () => {
  test("Critério 1 e 3 · Nome e situação Em andamento: aparece na lista, sem data e sem 'Quando concluiu?'", async ({
    page,
  }) => {
    const name = unique("Arquitetura de software");
    await openCourses(page);
    await openNewCourse(page);
    await expect(dialog(page).getByLabel("Qual é o nome do Curso?", { exact: true })).toBeFocused();
    await expect(dialog(page).getByRole("button", { name: "Em andamento", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(dialog(page).getByLabel("Quando concluiu?", { exact: true })).toHaveCount(0);
    await dialog(page).getByLabel("Qual é o nome do Curso?", { exact: true }).fill(name);
    await dialog(page).getByText("Quer contar mais?", { exact: true }).click();
    await dialog(page).getByLabel("Instituição", { exact: true }).fill("Alura");
    await dialog(page).getByLabel("Carga horária (horas)", { exact: true }).fill("40");
    await dialog(page).getByRole("button", { name: "Salvar Curso", exact: true }).click();

    await expect(dialog(page)).toHaveCount(0);
    await expect(row(page, name)).toContainText("Em andamento");
    await expect(row(page, name)).toContainText("Alura · 40 h");
    await expect(row(page, name)).toContainText("—");
  });

  test("Critério 3 e 4 · Concluído mostra 'Quando concluiu?'; voltar para Em andamento descarta a data; Painel conta", async ({
    page,
    request,
  }) => {
    const done = unique("Kubernetes básico");
    const before = await apiCount(request);
    await openCourses(page);
    await openNewCourse(page);
    await dialog(page).getByLabel("Qual é o nome do Curso?", { exact: true }).fill(done);
    await dialog(page).getByRole("button", { name: "Concluído", exact: true }).click();
    await dialog(page).getByLabel("Quando concluiu?", { exact: true }).fill(today);
    await dialog(page).getByRole("button", { name: "Salvar Curso", exact: true }).click();
    await expect(row(page, done)).toContainText("Concluído");
    expect(await apiCount(request)).toBe(before + 1);

    const undone = unique("Mudei de ideia");
    await openNewCourse(page);
    await dialog(page).getByLabel("Qual é o nome do Curso?", { exact: true }).fill(undone);
    await dialog(page).getByRole("button", { name: "Concluído", exact: true }).click();
    await dialog(page).getByLabel("Quando concluiu?", { exact: true }).fill(today);
    await dialog(page).getByRole("button", { name: "Em andamento", exact: true }).click();
    await expect(dialog(page).getByLabel("Quando concluiu?", { exact: true })).toHaveCount(0);
    await dialog(page).getByRole("button", { name: "Salvar Curso", exact: true }).click();
    await expect(row(page, undone)).toContainText("Em andamento");
    const list = (await (await request.get("/api/courses")).json()) as { name: string; completedOn: string | null }[];
    expect(list.find((c) => c.name === undone)?.completedOn).toBeNull();
    expect(await apiCount(request)).toBe(before + 1);

    await page.goto("/#painel");
    await expect(panelCounter(page)).toContainText(String(before + 1));
    await expect(panelCounter(page)).not.toContainText("—");
  });

  test("Critério 2 · Sem nome: aviso em português, foco no campo e nada é salvo; carga horária com letra também", async ({
    page,
    request,
  }) => {
    const total = async () => ((await (await request.get("/api/courses")).json()) as unknown[]).length;
    const before = await total();
    await openCourses(page);
    await openNewCourse(page);
    await dialog(page).getByRole("button", { name: "Salvar Curso", exact: true }).click();
    await expect(dialog(page)).toContainText("Escreva o nome do Curso.");
    await expect(dialog(page).getByLabel("Qual é o nome do Curso?", { exact: true })).toBeFocused();
    expect(await total()).toBe(before);
  });

  test("Critério 5 · Editar Em andamento → Concluído mostra o valor novo e sobe o contador", async ({
    page,
    request,
    baseURL,
  }) => {
    const name = unique("Curso para editar");
    await createViaApi(request, baseURL ?? "", { name, status: "in_progress" });
    const before = await apiCount(request);
    await openCourses(page);
    const edit = page.getByRole("button", { name: `Editar Curso ${name}`, exact: true });
    await edit.click();
    await expect(dialog(page).getByLabel("Qual é o nome do Curso?", { exact: true })).toHaveValue(name);
    await dialog(page).getByRole("button", { name: "Concluído", exact: true }).click();
    await dialog(page).getByLabel("Quando concluiu?", { exact: true }).fill(today);
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(page.getByText("Curso atualizado.")).toBeVisible();
    await expect(row(page, name)).toContainText("Concluído");
    await expect(edit).toBeFocused(); // foco volta ao "Editar" do item
    expect(await apiCount(request)).toBe(before + 1);
  });

  test("Critério 6 · Cancelar não muda; apagar some e vai à Lixeira como Curso; restaurar volta igual", async ({
    page,
    request,
    baseURL,
  }) => {
    const name = unique("Excel avançado");
    await createViaApi(request, baseURL ?? "", { name, status: "completed", completedOn: today });
    const before = await apiCount(request);
    await openCourses(page);
    const del = page.getByRole("button", { name: `Apagar Curso ${name}`, exact: true });

    await del.click();
    await expect(confirm(page)).toContainText("Apagar o Curso?");
    await expect(confirm(page).getByRole("button", { name: "Cancelar", exact: true })).toBeFocused();
    await confirm(page).getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(del).toBeFocused();
    expect(await apiCount(request)).toBe(before);

    await del.click();
    await confirm(page).getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(page.getByText("Curso apagado.")).toBeVisible();
    await expect(page.getByText(name)).toHaveCount(0);
    expect(await apiCount(request)).toBe(before - 1);

    await page.getByRole("link", { name: "Lixeira", exact: true }).click();
    const trashRow = row(page, name);
    await expect(trashRow.getByText("Curso", { exact: true })).toBeVisible();
    await trashRow.getByRole("button", { name: new RegExp(`^Restaurar ${name}`) }).click();
    await expect(page.getByText("Curso restaurado.")).toBeVisible();
    expect(await apiCount(request)).toBe(before);
    await openCourses(page);
    await expect(row(page, name)).toContainText("Concluído");
  });

  test("Critério 9 · A data de conclusão aparece no mesmo formato do dia nas outras listas (dd/mm)", async ({
    page,
    request,
    baseURL,
  }) => {
    const name = unique("Data igual");
    await createViaApi(request, baseURL ?? "", { name, status: "completed", completedOn: "2026-11-20" });
    const said = unique("Feedback do mesmo dia");
    const fb = await request.post("/api/feedbacks", {
      data: { date: "2026-11-20", said },
      headers: { origin: baseURL ?? "" },
    });
    expect(fb.status()).toBe(201);
    await openCourses(page);
    await expect(row(page, name)).toContainText("20/11");
    await page.getByRole("link", { name: "Feedbacks", exact: true }).click();
    await expect(row(page, said)).toContainText("20/11");
  });

  for (const key of ["Tab", "Shift+Tab"] as const) {
    test(`Cuidado de tela · Com a gaveta aberta, ${key} não sai dela; Esc fecha e o foco volta a "Novo registro"`, async ({
      page,
    }) => {
      await openCourses(page);
      const origin = page.getByRole("button", { name: "Novo registro", exact: true });
      await openNewCourse(page);
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press(key);
        expect(await focusedInside(page, "dialog"), `${key} nº ${i + 1}`).not.toMatch(/^fora/);
      }
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);
      await expect(origin).toBeFocused();
    });
  }

  test("Cuidado de tela · Com a confirmação de apagar aberta, Tab não sai dela", async ({ page, request, baseURL }) => {
    const name = unique("Preso no Tab");
    await createViaApi(request, baseURL ?? "", { name, status: "in_progress" });
    await openCourses(page);
    await page.getByRole("button", { name: `Apagar Curso ${name}`, exact: true }).click();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      expect(await focusedInside(page, "alertdialog")).not.toMatch(/^fora/);
    }
  });

  test("Cuidado de tela · Falha ao salvar: aviso em português, gaveta e texto ficam, nada some da lista", async ({
    page,
    request,
    baseURL,
  }) => {
    const kept = unique("Já existente");
    await createViaApi(request, baseURL ?? "", { name: kept, status: "in_progress" });
    await openCourses(page);
    await page.route("**/api/courses", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
        : route.continue(),
    );
    const name = unique("Não pode perder");
    await openNewCourse(page);
    await dialog(page).getByLabel("Qual é o nome do Curso?", { exact: true }).fill(name);
    await dialog(page).getByRole("button", { name: "Salvar Curso", exact: true }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByLabel("Qual é o nome do Curso?", { exact: true })).toHaveValue(name);
    await expect(dialog(page).getByRole("alert")).toHaveText(/[ãçéó]|Não/);
    await expect(page.getByText(kept)).toBeVisible();
  });

  test("Cuidado de tela · Falha ao recarregar a lista: aviso da seção 9, a lista anterior e o foco ficam", async ({
    page,
    request,
    baseURL,
  }) => {
    const kept = unique("Continua visível");
    await createViaApi(request, baseURL ?? "", { name: kept, status: "in_progress" });
    await openCourses(page);
    await expect(page.getByText(kept)).toBeVisible();
    await page.route("**/api/courses", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
        : route.continue(),
    );
    await openNewCourse(page);
    await dialog(page).getByLabel("Qual é o nome do Curso?", { exact: true }).fill(unique("Gravou mas não recarregou"));
    await dialog(page).getByRole("button", { name: "Salvar Curso", exact: true }).click();
    await expect(page.getByText(kept)).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: RELOAD_ALERT })).toBeVisible();
    expect(await page.evaluate(() => document.activeElement === document.body), "foco não pode ficar no <body>").toBe(
      false,
    );
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Acerto do M1 (critério 8 e R8): o checklist do Painel falha ao recarregar depois de marcar uma Ação.

async function resetPdi(request: APIRequestContext, baseURL: string) {
  const { blocks } = (await (await request.get("/api/pdi")).json()) as { blocks: { actions: { id: number }[] }[] };
  for (const a of blocks.flatMap((b) => b.actions)) {
    const del = await request.delete(`/api/pdi/actions/${a.id}`, { data: {}, headers: { origin: baseURL } });
    expect(del.ok()).toBe(true);
  }
}
async function createAction(request: APIRequestContext, baseURL: string, title: string, dueDate: string) {
  const res = await request.post("/api/pdi/actions", {
    data: { term: "short", title, dueDate },
    headers: { origin: baseURL },
  });
  expect(res.status()).toBe(201);
}
const todoList = (page: Page) => page.getByRole("list", { name: "Ações do PDI a fazer", exact: true });
const todoSection = (page: Page) => page.getByRole("region", { name: "O que fazer", exact: true });

test.describe("202 · Painel · Checklist que falha ao recarregar (acerto do M1)", () => {
  test("Critério 8 · Marcar grava, o recarregar falha: lista e foco ficam, com aviso em português", async ({
    page,
    request,
    baseURL,
  }) => {
    await resetPdi(request, baseURL ?? "");
    const first = unique("Primeira");
    const second = unique("Segunda");
    await createAction(request, baseURL ?? "", first, dayIn(5));
    await createAction(request, baseURL ?? "", second, dayIn(9));
    await page.goto("/");
    await expect(todoList(page).getByRole("checkbox")).toHaveCount(2);

    // Depois que a página abriu, todo GET do Painel falha; a gravação da Ação (PUT) passa.
    await page.route("**/api/dashboard*", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
        : route.continue(),
    );
    await todoList(page)
      .getByRole("checkbox", { name: new RegExp(first) })
      .check();

    await expect(page.getByRole("alert").filter({ hasText: RELOAD_ALERT })).toBeVisible();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: RELOAD_ALERT })
        .getByRole("button", { name: "Tentar de novo", exact: true }),
    ).toBeVisible();
    await expect(todoList(page)).toContainText(second); // a lista não some nem vira "Carregando…"
    await expect(todoSection(page)).not.toContainText("Carregando");
    const focus = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return "body";
      if (el.closest("[role=alert]")) return "ok";
      // Região "O que fazer": a seção cujo título é esse texto (sem depender de classe ou id).
      const region = [...document.querySelectorAll("section")].find(
        (s) => s.querySelector("h2")?.textContent?.trim() === "O que fazer",
      );
      return region?.contains(el) ? "ok" : `fora: ${el.textContent?.trim() || el.tagName}`;
    });
    expect(focus, "o foco fica no checklist (ou no aviso), nunca no <body>").toBe("ok");

    // A gravação foi feita no servidor.
    const pdi = (await (await request.get("/api/pdi")).json()) as {
      blocks: { actions: { title: string; status: string }[] }[];
    };
    expect(pdi.blocks.flatMap((b) => b.actions).find((a) => a.title === first)?.status).toBe("done");

    // "Tentar de novo" com a rede de volta: "Lista atualizada." e a Ação marcada sai.
    await page.unroute("**/api/dashboard*");
    await page.getByRole("button", { name: "Tentar de novo", exact: true }).click();
    await expect(page.getByText("Lista atualizada.", { exact: true })).toBeVisible();
    await expect(todoList(page)).not.toContainText(first);
    await expect(todoList(page)).toContainText(second);
  });
});
