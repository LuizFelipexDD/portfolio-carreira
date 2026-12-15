// Ticket 701 · Tela: Feedback com título e nova ordem; Certificado do Curso à vista. Escrito ANTES do código.
// Contrato assumido (docs/specs/tests/701.md): campo "Título" (opcional, 120 letras) primeiro no formulário (705) e sem "Quer contar mais?";
// ordem na lista e no Painel: tipo, título, "<contexto> com <quem>" (704), data, o que foi dito, Competências (706; DOM e tela).
// O banco do teste é compartilhado: nomes únicos. Capturas em .tmp/tester-701.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { orderProblems, textSpots, usesCssReorder } from "./feedback-order.ts";
import { choose } from "./records-menu.ts";

const SHOTS = ".tmp/tester-701";
const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const dialog = (page: Page) => page.getByRole("dialog");
const DATE = /\d{2}\/\d{2}/;

async function seed(request: APIRequestContext, baseURL: string, data: Record<string, unknown>) {
  const res = await request.post("/api/feedbacks", { data: { date: today, ...data }, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number };
}
const openList = (page: Page) => page.goto("/#feedbacks");
const row = (page: Page, text: string) => page.getByRole("listitem").filter({ hasText: text });
async function openNew(page: Page) {
  await openList(page);
  await page.getByRole("button", { name: "Novo registro", exact: true }).click();
  await dialog(page).getByRole("button", { name: "Feedback", exact: true }).click();
  return dialog(page);
}

test.describe("701 · Feedback: título e ordem", () => {
  test("Critério 1 · Com título a lista mostra: tipo, título, conversa, data, o que foi dito e Competência, nesta ordem (706) (DOM e tela)", async ({
    page,
    request,
    baseURL,
  }) => {
    const said = unique("Conduziu bem a conversa");
    const title = unique("Retro do trimestre");
    const skill = unique("Escuta");
    await seed(request, baseURL as string, {
      said,
      title,
      giver: "Ana Souza",
      context: "one_on_one",
      type: "improvement",
      competencies: [skill],
    });
    await openList(page);
    const item = row(page, said);
    await expect(item).toBeVisible();
    const spots = await textSpots(item);
    expect(orderProblems(spots, ["Ponto de melhoria", title, "1:1 com Ana Souza", DATE, said, skill])).toEqual([]);
    expect(await usesCssReorder(item), "a ordem tem de vir do DOM, não de CSS").toEqual([]);
    await page.screenshot({ path: `${SHOTS}/lista-com-titulo.png` });
  });

  test("Critério 2 · Feedback sem título: nenhuma linha de título, nenhum elemento vazio e o resto na mesma ordem", async ({
    page,
    request,
    baseURL,
  }) => {
    const said = unique("Sem título nenhum");
    await seed(request, baseURL as string, { said, giver: "Bruno Lima", context: "informal" });
    await openList(page);
    const item = row(page, said);
    await expect(item).toBeVisible();
    expect(orderProblems(await textSpots(item), ["Elogio", "Informal com Bruno Lima", DATE, said])).toEqual([]);
    await expect(item).not.toContainText(/null|undefined|Título/);
    const empties = await item.evaluate((root) =>
      Array.from(root.querySelectorAll("*"))
        .filter(
          (el) =>
            el.children.length === 0 &&
            (el.textContent ?? "").trim() === "" &&
            el.tagName !== "svg" &&
            !el.closest("svg") &&
            el.tagName !== "BUTTON" &&
            el.tagName !== "INPUT",
        )
        .map((el) => `${el.tagName}.${el.className}`),
    );
    expect(empties, "elementos vazios no item").toEqual([]);
  });

  test("Critério 4 · Os Feedbacks recentes do Painel seguem a mesma ordem, com o título", async ({
    page,
    request,
    baseURL,
  }) => {
    const said = unique("Painel ordem");
    const title = unique("Título do painel");
    await seed(request, baseURL as string, {
      said,
      title,
      giver: "Carla Dias",
      context: "appraisal",
      type: "praise",
      date: "3000-01-01", // depois das datas 2999 do 403, no mesmo banco
    });
    await page.goto("/#painel");
    const item = page.getByRole("list", { name: "Feedbacks recentes" }).getByRole("listitem").filter({ hasText: said });
    await expect(item).toBeVisible();
    expect(orderProblems(await textSpots(item), ["Elogio", title, "Avaliação com Carla Dias", DATE, said])).toEqual([]);
    expect(await usesCssReorder(item)).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/painel.png` });
  });

  test("705 · Formulário: Título, o que disseram, tipo e data, nesta ordem; abre no Título, Tab segue a tela e o erro foca o campo certo", async ({
    page,
  }) => {
    const drawer = await openNew(page);
    const titleField = drawer.getByLabel("Título", { exact: true });
    await expect(titleField).toBeVisible(); // sem abrir "Quer contar mais?"
    await expect(titleField).toBeFocused();
    await expect(drawer.getByText("Quer contar mais?", { exact: true })).toBeVisible();
    const said = drawer.getByLabel("O que disseram?", { exact: true });
    const improvement = drawer.getByRole("button", { name: "Ponto de melhoria", exact: true });
    const date = drawer.getByLabel("Quando?", { exact: true });
    const [t, s, i, d] = await Promise.all([
      titleField.boundingBox(),
      said.boundingBox(),
      improvement.boundingBox(),
      date.boundingBox(),
    ]);
    expect((s?.y ?? 0) > (t?.y ?? 9999), "'O que disseram?' depois do Título").toBe(true);
    expect((i?.y ?? 0) > (s?.y ?? 9999), "tipo depois de 'O que disseram?'").toBe(true);
    expect((d?.y ?? 0) > (i?.y ?? 9999), "data depois do tipo").toBe(true);
    await page.keyboard.press("Tab");
    await expect(said).toBeFocused();
    await page.screenshot({ path: `${SHOTS}/formulario.png` });
    await drawer.getByRole("button", { name: /^Salvar/ }).click();
    await expect(said).toBeFocused();
  });

  test("Critério 3 · Criar com título (aparado), editar para outro e apagar: a lista acompanha cada passo", async ({
    page,
  }) => {
    const said = unique("Texto do título");
    const title = unique("Primeiro título");
    const drawer = await openNew(page);
    await drawer.getByLabel("Quando?", { exact: true }).fill(today);
    await drawer.getByLabel("O que disseram?", { exact: true }).fill(said);
    await drawer.getByLabel("Título", { exact: true }).fill(`  ${title}  `);
    await drawer.getByRole("button", { name: "Salvar Feedback", exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(row(page, said)).toContainText(title);

    const next = unique("Segundo título");
    await choose(page, "Feedback", said, "Editar");
    await expect(dialog(page).getByLabel("Título", { exact: true })).toHaveValue(title);
    await dialog(page).getByLabel("Título", { exact: true }).fill(next);
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(row(page, said)).toContainText(next);
    await expect(row(page, said)).not.toContainText(title);

    await choose(page, "Feedback", said, "Editar");
    await dialog(page).getByLabel("Título", { exact: true }).fill("");
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(row(page, said)).not.toContainText(next);
    expect(orderProblems(await textSpots(row(page, said)), ["Elogio", DATE, said])).toEqual([]);
  });

  test("Critério 3 · 121 letras no título: o Feedback não é salvo e aparece o aviso de 120 em português", async ({
    page,
  }) => {
    const said = unique("Título longo");
    const drawer = await openNew(page);
    await drawer.getByLabel("Quando?", { exact: true }).fill(today);
    await drawer.getByLabel("O que disseram?", { exact: true }).fill(said);
    await drawer.getByLabel("Título", { exact: true }).fill("é".repeat(121));
    await drawer.getByRole("button", { name: "Salvar Feedback", exact: true }).click();
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText(/120/);
    await expect(row(page, said)).toHaveCount(0);
  });

  test("Critério 1 · No celular (375 px) a ordem é a mesma e nada estoura a largura", async ({
    page,
    request,
    baseURL,
  }) => {
    const said = unique("Celular ordem");
    const title = unique("Título celular");
    await seed(request, baseURL as string, { said, title, giver: "Duda Reis", context: "one_on_one" });
    await page.setViewportSize({ width: 375, height: 800 });
    await openList(page);
    const item = row(page, said);
    await expect(item).toBeVisible();
    expect(orderProblems(await textSpots(item), ["Elogio", title, "1:1 com Duda Reis", DATE, said])).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/celular.png` });
  });
});

test.describe("701 · Certificado do Curso à vista", () => {
  const PDF = Buffer.concat([
    Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\n"),
    Buffer.alloc(1024, 7),
    Buffer.from("\n%%EOF\n"),
  ]);
  const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: PDF });

  test("Critério 7 · No Curso novo, o 'Certificado' aparece sem abrir 'Quer contar mais?' e anexar, trocar e remover funcionam", async ({
    page,
    request,
  }) => {
    const name = unique("Curso certificado");
    await page.goto("/#cursos");
    await page.getByRole("button", { name: "Novo registro", exact: true }).click();
    await dialog(page).getByRole("button", { name: "Curso", exact: true }).click();
    const drawer = dialog(page);
    await drawer.getByLabel("Qual é o nome do Curso?", { exact: true }).fill(name);
    const group = drawer.getByRole("group", { name: "Certificado", exact: true });
    await expect(group).toBeVisible(); // sem clicar em "Quer contar mais?"
    await expect(group.getByRole("button", { name: "Escolher arquivo", exact: true })).toBeVisible();
    await drawer.locator('input[type="file"]').setInputFiles(pdf("certificado.pdf"));
    await expect(group).toContainText(/certificado\.pdf · .* · será enviado ao salvar/);
    await drawer.getByRole("button", { name: "Salvar Curso", exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    const item = row(page, name);
    await expect(item).toContainText("Certificado: certificado.pdf");
    await expect(
      item.getByRole("link", { name: `Abrir Certificado de ${name} (abre em nova aba)`, exact: true }),
    ).toHaveAttribute("target", "_blank");

    // Editar: o campo continua à vista; trocar o arquivo.
    await choose(page, "Curso", name, "Editar");
    const edit = dialog(page).getByRole("group", { name: "Certificado", exact: true });
    await expect(edit).toBeVisible();
    await dialog(page).locator('input[type="file"]').setInputFiles(pdf("novo.pdf"));
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(row(page, name)).toContainText("Certificado: novo.pdf");

    // Remover.
    await choose(page, "Curso", name, "Editar");
    await dialog(page)
      .getByRole("group", { name: "Certificado", exact: true })
      .getByRole("button", { name: "Remover", exact: true })
      .click();
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(row(page, name)).not.toContainText("Certificado:");
    const list = (await (await request.get("/api/courses")).json()) as Array<{ name: string; attachment: unknown }>;
    expect(list.find((c) => c.name === name)?.attachment).toBeNull();
  });
});
