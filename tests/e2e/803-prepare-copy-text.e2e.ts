// 803 · "Copiar como texto" na tela "Preparar 1:1" (docs/design/M8.md §4): copia o que a tela mostra, confirma em
// palavras (também ao leitor de tela), o foco fica no botão, grupo vazio fica de fora e, se o navegador recusar,
// mostra o texto selecionado para copiar à mão. A tela só lê. O banco é compartilhado: nomes únicos; períodos de 1993.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const SHOTS = ".tmp/fullstack-803";
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

async function send(request: APIRequestContext, baseURL: string, method: "post" | "put", path: string, data: object) {
  const res = await request[method](path, { data, headers: { origin: baseURL } });
  expect(res.ok(), await res.text()).toBe(true);
  return (await res.json()) as { id: number };
}

/** Período de um dia só, com uma Entrega, um Elogio, um Curso e uma Ação feita (a data da Ação é a de hoje). */
async function seedDay(request: APIRequestContext, baseURL: string, day: string) {
  const delivery = unique("Entrega 803");
  await send(request, baseURL, "post", "/api/deliveries", { date: day, title: delivery, result: "deu certo" });
  const praise = unique("Elogio 803");
  await send(request, baseURL, "post", "/api/feedbacks", {
    date: day,
    type: "praise",
    title: praise,
    context: "one_on_one",
    giver: "Tschumi",
    said: "Muito bom.",
  });
  const course = unique("Curso 803");
  await send(request, baseURL, "post", "/api/courses", { name: course, status: "completed", completedOn: day });
  return { delivery, praise, course };
}

const copyButton = (page: Page) => page.locator(".prep-copy-btn");

async function pickDates(page: Page, from: string, to: string) {
  await page.getByRole("group", { name: "Período" }).getByRole("button", { name: "Datas", exact: true }).click();
  await page.getByLabel("De", { exact: true }).fill(from);
  await page.getByLabel("Até", { exact: true }).fill(to);
  await expect(page.locator(".prep-phrase")).toHaveText(/, as datas que você escolheu\.$/);
}

function watchWrites(page: Page) {
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/") && r.method() !== "GET") writes.push(`${r.method()} ${r.url()}`);
  });
  return writes;
}

test.describe("803 · Copiar como texto", () => {
  test("Critérios 1 a 3 · copia o período e os grupos na ordem, confirma, o foco fica e copia de novo", async ({
    page,
    context,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
    const day = "1993-05-20";
    const { delivery, praise, course } = await seedDay(request, base, day);
    const writes = watchWrites(page);
    await page.goto("/#preparar");
    await pickDates(page, day, day);

    const button = copyButton(page);
    await expect(button).toHaveAccessibleName("Copiar como texto");
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toBeFocused();
    await expect(button).toHaveAccessibleName("Copiado");
    await expect(page.getByRole("status").filter({ hasText: "Texto copiado." })).toHaveCount(1);
    await page.screenshot({ path: `${SHOTS}/copied-1280.png` });

    // O Windows devolve a área de transferência com \r\n: compara com \n.
    const readClipboard = async () =>
      (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");
    const text = await readClipboard();
    const lines = text.split("\n");
    expect(lines[0]).toBe("Preparar 1:1 · de 20/05/1993 a 20/05/1993 (as datas que você escolheu)");
    expect(lines[1]).toBe("");
    expect(text).toContain(`- 20/05/1993 · ${delivery} · Resultado: deu certo`);
    expect(text).toContain(`- 20/05/1993 · ${praise} · 1:1 com Tschumi: "Muito bom."`);
    expect(text).toContain(`- 20/05/1993 · ${course}`);
    // Ordem da tela; grupos vazios ficam de fora (nada de "Pontos de melhoria (0)" nem "Ações feitas").
    const heads = lines.filter((l) => /^[A-ZÀ-ú].* \(\d+\)$/.test(l));
    const order = ["Entregas", "Elogios", "Pontos de melhoria", "Cursos concluídos", "Ações feitas"];
    const names = heads.map((h) => h.replace(/ \(\d+\)$/, ""));
    expect(names).toEqual(order.filter((g) => names.includes(g)));
    expect(names).not.toContain("Ações feitas");
    expect(text).not.toMatch(/\(0\)/);
    // Texto simples: cada item numa linha com hífen, sem marcação.
    for (const line of lines.slice(2)) expect(line).toMatch(/^(- |[A-ZÀ-ú].* \(\d+\)$)/);
    expect(text).not.toMatch(/[*#<>|]/);

    // Volta ao rótulo e copia de novo.
    await expect(button).toHaveAccessibleName("Copiar como texto", { timeout: 4000 });
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await button.click();
    await expect(button).toHaveAccessibleName("Copiado");
    expect(await readClipboard()).toBe(text);

    // Tudo vazio: só o período.
    await pickDates(page, "1993-01-01", "1993-01-02");
    await copyButton(page).click();
    await expect(copyButton(page)).toHaveAccessibleName("Copiado");
    expect(await readClipboard()).toBe("Preparar 1:1 · de 01/01/1993 a 02/01/1993 (as datas que você escolheu)");
    expect(writes).toEqual([]);
  });

  test("Critério 4 · cópia recusada: aviso em português e o texto selecionado para copiar à mão (360 px)", async ({
    page,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    const day = "1993-06-10";
    const { delivery } = await seedDay(request, base, day);
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () => Promise.reject(new DOMException("negado", "NotAllowedError"));
    });
    const writes = watchWrites(page);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/#preparar");
    await pickDates(page, day, day);
    await copyButton(page).click();

    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "O navegador não deixou copiar. O texto está abaixo, já selecionado: aperte Ctrl+C." }),
    ).toBeVisible();
    const box = page.getByLabel("Texto para copiar", { exact: true });
    await expect(box).toBeFocused();
    await expect(box).toHaveAttribute("readonly", "");
    const value = await box.inputValue();
    expect(value.split("\n")[0]).toBe("Preparar 1:1 · de 10/06/1993 a 10/06/1993 (as datas que você escolheu)");
    expect(value).toContain(delivery);
    const selected = await box.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd]);
    expect(selected).toEqual([0, value.length]);
    await expect(copyButton(page)).toHaveAccessibleName("Copiar como texto");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/refused-360.png`, fullPage: true });

    // Trocar o período tira o texto antigo.
    await pickDates(page, "1993-01-01", "1993-01-02");
    await expect(box).toHaveCount(0);
    expect(writes).toEqual([]);
  });

  // Defeito aberto na validação do 803 (baixa). Falha hoje de propósito (test.fail): quem corrigir apaga a linha
  // test.fail, e o teste passa a valer como regressão. Se passar antes, o Playwright avisa.
  test.describe("Defeitos abertos", () => {
    test("D-01 · recusada de novo, a cópia leva o foco de volta ao campo com o texto todo selecionado", async ({
      page,
      request,
      baseURL,
    }) => {
      test.fail(true, "D-01 aberto (803): ao corrigir, apague esta linha.");
      const day = "1993-07-10";
      await send(request, baseURL as string, "post", "/api/deliveries", { date: day, title: unique("Entrega D-01") });
      await page.addInitScript(() => {
        navigator.clipboard.writeText = () => Promise.reject(new DOMException("negado", "NotAllowedError"));
      });
      const writes = watchWrites(page);
      await page.goto("/#preparar");
      await pickDates(page, day, day);
      const button = copyButton(page);
      await button.click();
      const box = page.getByLabel("Texto para copiar", { exact: true });
      await expect(box).toBeFocused();

      // A pessoa volta ao botão pelo teclado (a seleção já tinha saído) e aperta de novo: o navegador recusa outra vez.
      await box.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 0));
      await page.keyboard.press("Shift+Tab");
      await expect(button).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(box).toBeFocused();
      const length = (await box.inputValue()).length;
      const selected = await box.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd]);
      expect(selected).toEqual([0, length]);
      expect(writes).toEqual([]);
    });
  });
});
