// Ticket 601b · Tela (escrita ANTES do código; contrato em docs/specs/tests/601b.md e docs/design/M6.md §3 e §4):
// campo "Competências" (etiquetas) em "Quer contar mais?" de Entrega, Curso e Feedback, os 4 campos da Entrega do Brief,
// e "Competência (opcional)" na Ação do PDI. Capturas em .tmp/tester-601b. Rode só: npx playwright test 601b
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { actionToggle, expandAction } from "./pdi-compat.ts";

const SHOTS = ".tmp/tester-601b";
const unique = (l: string) => `${l}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const dialog = (page: Page) => page.getByRole("dialog");
const tagField = (page: Page) => dialog(page).getByLabel("Competências", { exact: true });
const chip = (page: Page, name: string) => dialog(page).getByRole("button", { name: `Remover ${name}`, exact: true });
const row = (page: Page, text: string) => page.getByRole("listitem").filter({ hasText: text });
let origin = "";

async function post(request: APIRequestContext, url: string, data: Record<string, unknown>) {
  const res = await request.post(url, { data, headers: { origin } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number } & Record<string, unknown>;
}
const competencies = async (request: APIRequestContext) =>
  (await (await request.get("/api/competencies")).json()) as {
    id: number;
    name: string;
    type: string;
    currentLevel: number | null;
  }[];
const findComp = async (request: APIRequestContext, name: string) =>
  (await competencies(request)).filter((c) => c.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"));

async function openNew(page: Page, kind: "Entrega" | "Curso" | "Feedback") {
  await page.goto(kind === "Entrega" ? "/#entregas" : kind === "Curso" ? "/#cursos" : "/#feedbacks");
  await page.getByRole("button", { name: "Novo registro", exact: true }).click();
  await dialog(page).getByRole("button", { name: kind, exact: true }).click();
}
async function openMore(page: Page) {
  const summary = dialog(page).getByText("Quer contar mais?", { exact: true });
  if ((await dialog(page).locator("details.extra[open]").count()) === 0) await summary.click();
}
async function newDelivery(page: Page, title: string) {
  await openNew(page, "Entrega");
  await dialog(page).getByLabel("O que você entregou?").fill(title);
  await openMore(page);
}

test.beforeEach(({ baseURL }) => {
  origin = baseURL ?? "";
});

test.describe("601b · Etiquetas na gaveta da Entrega", () => {
  test("Critério 2 · 'python' (minúsculas) + Enter vira o chip 'Python' sem duplicar, liga e aparece nas evidências", async ({
    page,
    request,
  }) => {
    const name = unique("Py");
    const c = await post(request, "/api/competencies", { name, type: "technical", currentLevel: 3, targetLevel: 4 });
    const title = unique("Entrega com etiqueta ");
    await newDelivery(page, title);
    await tagField(page).fill(name.toLowerCase());
    await tagField(page).press("Enter");
    await expect(chip(page, name)).toBeVisible(); // nome da Competência, não o texto digitado
    await expect(dialog(page).getByRole("status").filter({ hasText: "é nova" })).toHaveCount(0);
    await expect(dialog(page)).toBeVisible(); // Enter no campo não salva a gaveta
    await dialog(page).getByRole("button", { name: "Salvar Entrega", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    expect(await findComp(request, name)).toHaveLength(1);
    await expect(row(page, title).locator(".chips")).toContainText(name);
    await page.goto(`/#competencias/${c.id}`);
    await expect(page.getByRole("link", { name: title })).toBeVisible(); // evidência (o aviso "salva" não é link)
    await page.screenshot({ path: `${SHOTS}/evidencia.png`, fullPage: true });
  });

  test("Critério 3 · etiqueta nova avisa em role=status e nasce Competência técnica sem nível", async ({
    page,
    request,
  }) => {
    const name = unique("Go");
    await newDelivery(page, unique("Entrega Go "));
    await tagField(page).fill(name);
    await tagField(page).press("Enter");
    await expect(chip(page, name)).toBeVisible();
    await expect(
      dialog(page)
        .getByRole("status")
        .filter({ hasText: `“${name}” é nova: vira Competência técnica sem nível.` }),
    ).toBeVisible();
    await dialog(page).getByRole("button", { name: "Salvar Entrega", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    expect(await findComp(request, name)).toMatchObject([{ type: "technical", currentLevel: null }]);
  });

  test("Texto digitado e não confirmado entra ao sair do campo, ao clicar em Salvar e com Ctrl+Enter", async ({
    page,
    request,
  }) => {
    const a = unique("Solta");
    const b = unique("Tab");
    const titleA = unique("Sem Enter ");
    await newDelivery(page, titleA);
    await tagField(page).fill(b);
    await tagField(page).press("Tab"); // sair do campo confirma
    await expect(chip(page, b)).toBeVisible();
    await tagField(page).fill(a); // fica só digitado
    await dialog(page).getByRole("button", { name: "Salvar Entrega", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    expect(await findComp(request, a)).toHaveLength(1);
    expect(await findComp(request, b)).toHaveLength(1);
    await expect(row(page, titleA).locator(".chips")).toContainText(a);

    const c = unique("Ctrl");
    const titleB = unique("Com Ctrl ");
    await newDelivery(page, titleB);
    await tagField(page).fill(c);
    await page.keyboard.press("Control+Enter");
    await expect(dialog(page)).toBeHidden();
    expect(await findComp(request, c)).toHaveLength(1);
    await expect(row(page, titleB).locator(".chips")).toContainText(c);
  });

  test("Teclado · vírgula adiciona, Backspace no campo vazio remove a última, × remove e leva o foco ao campo", async ({
    page,
  }) => {
    const [x, y, z] = [unique("A"), unique("B"), unique("C")];
    await newDelivery(page, unique("Teclado "));
    await tagField(page).pressSequentially(`${x},`);
    await expect(chip(page, x)).toBeVisible();
    await tagField(page).pressSequentially(`${y},`);
    await tagField(page).pressSequentially(`${z},`);
    await expect(tagField(page)).toHaveValue("");
    await tagField(page).press("Backspace");
    await expect(chip(page, z)).toHaveCount(0);
    await expect(chip(page, y)).toBeVisible();
    await chip(page, x).click();
    await expect(chip(page, x)).toHaveCount(0);
    await expect(tagField(page)).toBeFocused();
    const box = await chip(page, y).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(32);
    expect(box?.height).toBeGreaterThanOrEqual(32);
  });

  test("Repetir a etiqueta (outra caixa) não duplica o chip; sugestões (datalist) trazem as existentes", async ({
    page,
    request,
  }) => {
    const name = unique("Sug");
    await post(request, "/api/competencies", { name, type: "behavioral" });
    await newDelivery(page, unique("Sugestões "));
    await expect(dialog(page).locator(`datalist option[value="${name}"]`)).toHaveCount(1);
    await tagField(page).fill(name);
    await tagField(page).press("Enter");
    await tagField(page).fill(name.toUpperCase());
    await tagField(page).press("Enter");
    await expect(dialog(page).getByRole("button", { name: /^Remover / })).toHaveCount(1);
  });

  test("Limite · 120 letras entram; 121 dão erro em português e a gaveta continua aberta", async ({
    page,
    request,
  }) => {
    const ok = unique("L").padEnd(120, "x");
    await newDelivery(page, unique("Limite "));
    await tagField(page).fill(ok);
    await tagField(page).press("Enter");
    await dialog(page).getByRole("button", { name: "Salvar Entrega", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    expect(await findComp(request, ok)).toHaveLength(1);

    await newDelivery(page, unique("Limite 121 "));
    await tagField(page).fill(unique("M").padEnd(121, "y"));
    await tagField(page).press("Enter");
    await dialog(page).getByRole("button", { name: "Salvar Entrega", exact: true }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByRole("alert")).toContainText(/\S/);
    await expect(dialog(page).getByRole("alert")).not.toContainText(/error|undefined|SQLITE/i);
  });

  test("Se as sugestões não carregam, o campo continua aceitando texto e salva", async ({ page, request }) => {
    const name = unique("Offline");
    await page.route("**/api/competencies", (r) =>
      r.request().method() === "GET" ? r.fulfill({ status: 500, body: "x" }) : r.continue(),
    );
    await newDelivery(page, unique("Sem sugestões "));
    await tagField(page).fill(name);
    await tagField(page).press("Enter");
    await expect(chip(page, name)).toBeVisible();
    await dialog(page).getByRole("button", { name: "Salvar Entrega", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    expect(await findComp(request, name)).toHaveLength(1);
  });

  test("Editar · 'Quer contar mais?' abre sozinho com as etiquetas; trocar e remover persistem após recarregar", async ({
    page,
    request,
  }) => {
    const [a, b] = [unique("Ed"), unique("Ed")];
    const title = unique("Editar etiquetas ");
    await post(request, "/api/deliveries", { date: "2026-12-01", title, competencies: [a, b] });
    await page.goto("/#entregas");
    await expect(row(page, title).locator(".chips")).toContainText(a);
    await page.getByRole("button", { name: `Opções da Entrega ${title}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click();
    await expect(dialog(page).locator("details.extra[open]")).toHaveCount(1);
    await expect(chip(page, a)).toBeVisible();
    await chip(page, a).click();
    await dialog(page).getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    await page.reload();
    await expect(row(page, title).locator(".chips")).toContainText(b);
    await expect(row(page, title).locator(".chips")).not.toContainText(a);
  });

  test("Sem etiqueta, a linha da lista não mostra nada de etiquetas", async ({ page, request }) => {
    const title = unique("Sem etiqueta ");
    const tagged = unique("Com etiqueta ");
    await post(request, "/api/deliveries", { date: "2026-12-01", title });
    await post(request, "/api/deliveries", { date: "2026-12-01", title: tagged, competencies: ["Qualquer"] });
    await page.goto("/#entregas");
    await expect(row(page, tagged).locator(".chips")).toContainText("Qualquer");
    await expect(row(page, title)).toBeVisible();
    await expect(row(page, title).locator(".chips")).toHaveCount(0);
  });
});

test.describe("601b · Campos da Entrega do Brief (critério 10)", () => {
  test("'Quer contar mais?' tem os 4 campos; salvam, aparecem ao editar e persistem; Entrega antiga continua igual", async ({
    page,
    request,
  }) => {
    const old = unique("Entrega antiga ");
    await post(request, "/api/deliveries", { date: "2026-01-05", title: old });
    const title = unique("Entrega completa ");
    await newDelivery(page, title);
    const f = (re: RegExp) => dialog(page).getByLabel(re);
    await f(/^O que foi feito/).fill("Migrei a fila para o broker novo");
    await f(/^Valor entregue/).fill("Menos atraso nos pagamentos");
    await f(/^Desafios/).fill("Mensagens duplicadas");
    await f(/^Como resolvi/).fill("Chave de idempotência");
    await dialog(page).getByRole("button", { name: "Salvar Entrega", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    await page.reload();
    await page.getByRole("button", { name: `Opções da Entrega ${title}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click();
    await expect(dialog(page).locator("details.extra[open]")).toHaveCount(1);
    await expect(f(/^O que foi feito/)).toHaveValue("Migrei a fila para o broker novo");
    await expect(f(/^Valor entregue/)).toHaveValue("Menos atraso nos pagamentos");
    await expect(f(/^Desafios/)).toHaveValue("Mensagens duplicadas");
    await expect(f(/^Como resolvi/)).toHaveValue("Chave de idempotência");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: `Opções da Entrega ${old}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click();
    await openMore(page);
    await expect(f(/^O que foi feito/)).toHaveValue("");
    await expect(f(/^Como resolvi/)).toHaveValue("");
  });

  test("Os 4 campos são opcionais: salvar sem eles continua valendo", async ({ page, request }) => {
    const title = unique("Só título ");
    await newDelivery(page, title);
    await dialog(page).getByRole("button", { name: "Salvar Entrega", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    const list = (await (await request.get("/api/deliveries")).json()) as {
      title: string;
      whatWasDone: string | null;
    }[];
    expect(list.find((d) => d.title === title)?.whatWasDone).toBeNull();
  });
});

test.describe("601b · Curso e Feedback (critério 4)", () => {
  test("Curso: 'Competências' em 'Quer contar mais?' liga e a linha mostra a etiqueta", async ({ page, request }) => {
    const name = unique("Tool");
    const course = unique("Curso K8s ");
    await openNew(page, "Curso");
    await dialog(page).getByLabel("Qual é o nome do Curso?").fill(course);
    await openMore(page);
    await tagField(page).fill(name);
    await tagField(page).press("Enter");
    await dialog(page).getByRole("button", { name: "Salvar Curso", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    expect(await findComp(request, name)).toHaveLength(1);
    await expect(row(page, course).locator(".chips")).toContainText(name);
  });

  test("Feedback: etiqueta liga, aparece na linha e a Competência cita o Feedback nas evidências", async ({
    page,
    request,
  }) => {
    const name = unique("Citada");
    const said = unique("Falou muito bem ");
    await openNew(page, "Feedback");
    await dialog(page).getByLabel("O que disseram?", { exact: true }).fill(said);
    await openMore(page);
    await tagField(page).fill(name);
    await tagField(page).press("Enter");
    await dialog(page).getByRole("button", { name: "Salvar Feedback", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(row(page, said).locator(".chips")).toContainText(name);
    const [c] = await findComp(request, name);
    await page.goto(`/#competencias/${c?.id}`);
    await expect(page.getByText(said, { exact: false })).toBeVisible();
  });

  test("Lixeira · apagar a Competência tira a etiqueta da linha; restaurar traz de volta", async ({
    page,
    request,
  }) => {
    const name = unique("Lix");
    const title = unique("Entrega Lixeira ");
    await post(request, "/api/deliveries", { date: "2026-12-01", title, competencies: [name] });
    const [c] = await findComp(request, name);
    await page.goto("/#entregas");
    await expect(row(page, title).locator(".chips")).toContainText(name);
    expect((await request.delete(`/api/competencies/${c?.id}`, { data: {}, headers: { origin } })).status()).toBe(204);
    await page.reload();
    await expect(row(page, title).locator(".chips")).toHaveCount(0);
    expect(
      (await request.post(`/api/trash/competency/${c?.id}/restore`, { data: {}, headers: { origin } })).status(),
    ).toBe(204);
    await page.reload();
    await expect(row(page, title).locator(".chips")).toContainText(name);
  });
});

test.describe("601b · Competência na Ação do PDI (critério 5)", () => {
  async function goalWithAction(request: APIRequestContext) {
    const g = await post(request, "/api/pdi/goals", { term: "medium", text: unique("Objetivo 601b ") });
    return g;
  }
  async function openActionForm(page: Page, goalText: string) {
    await page.goto("/#pdi");
    await page.getByRole("button", { name: `+ Ação no Objetivo ${goalText}`, exact: true }).click();
  }

  test("O formulário tem 'Competência (opcional)' com 'Nenhuma' e as existentes; ligar mostra 'Competência: X' (link) no cartão aberto", async ({
    page,
    request,
  }) => {
    const name = unique("Lid");
    const c = await post(request, "/api/competencies", { name, type: "behavioral" });
    const g = await goalWithAction(request);
    const title = unique("Ação ligada ");
    await openActionForm(page, String(g.text));
    const select = page.getByLabel("Competência (opcional)", { exact: true });
    await expect(select).toHaveValue(""); // começa em Nenhuma
    await expect(select.getByRole("option", { name: "Nenhuma", exact: true })).toHaveCount(1);
    await expect(select.getByRole("option", { name, exact: true })).toHaveCount(1);
    await page.getByLabel("Ação", { exact: true }).fill(title);
    await page.getByLabel("Prazo", { exact: true }).fill("2030-03-01");
    await select.selectOption({ label: name });
    await page.getByRole("button", { name: "Adicionar Ação", exact: true }).click();
    await expandAction(page, title);
    const link = page.getByRole("link", { name, exact: true });
    await expect(link).toHaveAttribute("href", `#competencias/${c.id}`);
    await expect(page.getByText(`Competência: ${name}`, { exact: false })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/acao-ligada.png`, fullPage: true });
    await page.reload();
    await expandAction(page, title);
    await expect(page.getByText(`Competência: ${name}`, { exact: false })).toBeVisible();
    await page.goto(`/#competencias/${c.id}`);
    await expect(page.getByText(title, { exact: false })).toBeVisible(); // aparece nas ações da Competência
  });

  test("Ação sem Competência continua válida e o cartão não mostra a linha 'Competência:'", async ({
    page,
    request,
  }) => {
    const g = await goalWithAction(request);
    const title = unique("Ação sem ");
    await openActionForm(page, String(g.text));
    await expect(page.getByLabel("Competência (opcional)", { exact: true })).toHaveValue(""); // existe e começa em Nenhuma
    await page.getByLabel("Ação", { exact: true }).fill(title);
    await page.getByLabel("Prazo", { exact: true }).fill("2030-03-01");
    await page.getByRole("button", { name: "Adicionar Ação", exact: true }).click();
    await expandAction(page, title);
    await expect(page.getByText("Competência:", { exact: false })).toHaveCount(0);
  });

  test("Cartão recolhido não mostra a Competência", async ({ page, request }) => {
    const name = unique("Rec");
    const c = await post(request, "/api/competencies", { name, type: "technical" });
    const g = await goalWithAction(request);
    const title = unique("Ação recolhida ");
    await post(request, "/api/pdi/actions", { goalId: g.id, title, dueDate: "2030-03-01", competencyId: c.id });
    await page.goto("/#pdi");
    await expandAction(page, title);
    await expect(page.getByText(`Competência: ${name}`, { exact: false })).toBeVisible(); // aberto mostra
    await actionToggle(page, title).click();
    await expect(actionToggle(page, title)).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByText(`Competência: ${name}`, { exact: false })).toHaveCount(0);
  });

  test("Sem nenhuma Competência cadastrada: 'Cadastre em Competências para ligar aqui.'", async ({ page, request }) => {
    const g = await goalWithAction(request);
    await page.route("**/api/competencies", (r) =>
      r.request().method() === "GET" ? r.fulfill({ json: [] }) : r.continue(),
    );
    await openActionForm(page, String(g.text));
    await expect(page.getByText("Cadastre em Competências para ligar aqui.", { exact: true })).toBeVisible();
  });

  test("Editar a Ação: trocar para 'Nenhuma' tira a Competência do cartão", async ({ page, request }) => {
    const name = unique("Troca");
    const c = await post(request, "/api/competencies", { name, type: "technical" });
    const g = await goalWithAction(request);
    const title = unique("Ação editada ");
    await post(request, "/api/pdi/actions", { goalId: g.id, title, dueDate: "2030-03-01", competencyId: c.id });
    await page.goto("/#pdi");
    await expandAction(page, title);
    await page.getByRole("button", { name: `Opções da Ação ${title}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click();
    const select = page.getByLabel("Competência (opcional)", { exact: true });
    await expect(select.getByRole("option", { selected: true })).toHaveText(name);
    await select.selectOption({ label: "Nenhuma" });
    await page.getByRole("button", { name: /^Salvar/ }).click();
    await expandAction(page, title);
    await expect(page.getByText(`Competência: ${name}`, { exact: false })).toHaveCount(0);
  });
});

test.describe("601b · Celular e tema Escuro", () => {
  test("390 px · chip de nome longo quebra linha, sem rolagem lateral na gaveta, na lista e no cartão da Ação", async ({
    page,
    request,
  }) => {
    const long = unique("Nome").padEnd(120, "m");
    const title = unique("Longa ");
    await post(request, "/api/deliveries", { date: "2026-12-01", title, competencies: [long] });
    await page.setViewportSize({ width: 390, height: 800 });
    const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    await page.goto("/#entregas");
    expect(await noScroll()).toBe(true);
    await expect(row(page, title).locator(".chips")).toContainText(long.slice(0, 20));
    await page.screenshot({ path: `${SHOTS}/lista-390.png`, fullPage: true });
    await page.getByRole("button", { name: `Opções da Entrega ${title}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click();
    await expect(chip(page, long)).toBeVisible();
    expect(await noScroll()).toBe(true);
    expect(await dialog(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/gaveta-390.png`, fullPage: true });
    const target = await chip(page, long).boundingBox();
    expect(target?.height).toBeGreaterThanOrEqual(32);
  });

  test("Tema Escuro · chips, campo e aviso de etiqueta nova legíveis (contraste mínimo 4,5:1)", async ({
    page,
    request,
  }) => {
    const name = unique("Esc");
    await post(request, "/api/competencies", { name, type: "technical" });
    const title = unique("Escuro ");
    await post(request, "/api/deliveries", { date: "2026-12-01", title, competencies: [name] });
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
            if (col.length >= 3 && (col[3] ?? 1) > 0.5) return col;
          }
          return [0, 0, 0];
        };
        const out: string[] = [];
        for (const el of document.querySelectorAll(".chips li, .chips a, .drawer *, .entry *")) {
          const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim());
          if (!own) continue;
          const cs = getComputedStyle(el);
          const fg = parse(cs.color);
          const [x, y] = [lum(fg), lum(bgOf(el))].sort((p, q) => q - p);
          const ratio = ((x ?? 0) + 0.05) / ((y ?? 0) + 0.05);
          const size = Number.parseFloat(cs.fontSize);
          const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
          if (ratio < (large ? 3 : 4.5))
            out.push(`"${(el.textContent ?? "").trim().slice(0, 30)}" ${ratio.toFixed(2)}`);
        }
        return out;
      });
      for (const b of bad) low.push(`${where}: ${b}`);
    };
    await page.goto("/#entregas");
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
    await check("lista");
    await page.screenshot({ path: `${SHOTS}/escuro-lista.png`, fullPage: true });
    await page.getByRole("button", { name: `Opções da Entrega ${title}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click();
    await tagField(page).fill(unique("NovaEsc"));
    await tagField(page).press("Enter");
    await expect(dialog(page).getByRole("status").filter({ hasText: "é nova" })).toBeVisible();
    await page.waitForTimeout(350);
    await check("gaveta");
    await page.screenshot({ path: `${SHOTS}/escuro-gaveta.png`, fullPage: true });
    test.info().annotations.push({ type: "contraste", description: low.join(" | ") || "nenhum" });
    expect(low, low.join("\n")).toEqual([]);
  });
});
