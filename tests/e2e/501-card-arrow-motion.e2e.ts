// Ticket 501 · Cartão de Ação: seta fixa no canto superior direito (só gira), 3 pontinhos à esquerda dela com
// espaço reservado, animação de abrir (260 ms) e fechar (200 ms), "reduzir movimento", Tab e 390 px.
import { type APIRequestContext, expect, type Locator, type Page, test } from "@playwright/test";
import { actionMenu, actionToggle, resetPdi } from "./pdi-compat.ts";

const TZ = "America/Sao_Paulo";
const dayIn = (d: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + d * 86_400_000));
const unique = (label: string) => `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

let origin = "";
async function seed(request: APIRequestContext, title: string) {
  const g = await request.post("/api/pdi/goals", {
    data: { term: "short", text: unique("Objetivo") },
    headers: { origin },
  });
  expect(g.status()).toBe(201);
  const goalId = ((await g.json()) as { id: number }).id;
  const a = await request.post("/api/pdi/actions", {
    data: { goalId, title, dueDate: dayIn(30) },
    headers: { origin },
  });
  expect(a.status()).toBe(201);
}
async function openPdi(page: Page) {
  await page.goto("/#pdi");
  await expect(page.getByRole("heading", { level: 1, name: "Seu PDI", exact: true })).toBeVisible();
}
const card = (page: Page, title: string) =>
  actionToggle(page, title).locator('xpath=ancestor::div[contains(concat(" ", @class, " "), " pdi-act ")][1]');
const arrow = (toggle: Locator) => toggle.locator("svg");
const box = async (l: Locator) => {
  const b = await l.boundingBox();
  expect(b).not.toBeNull();
  return b as { x: number; y: number; width: number; height: number };
};
const bodyHeight = (page: Page, title: string) =>
  card(page, title)
    .locator(".pdi-act-body")
    .evaluate((el) => el.getBoundingClientRect().height);
/** Espera a animação acabar: a altura do miolo para de mudar. */
async function settle(page: Page, title: string) {
  let last = -1;
  await expect
    .poll(async () => {
      const h = await bodyHeight(page, title);
      const same = h === last;
      last = h;
      return same;
    })
    .toBe(true);
}

test.beforeEach(async ({ request, baseURL }) => {
  origin = baseURL ?? "";
  await resetPdi(request, origin);
});

test.describe("501 · Seta e animação do cartão de Ação", () => {
  test("Critérios 1 e 2 · seta e título na mesma caixa aberta e fechada; pontinhos à esquerda, espaço reservado", async ({
    page,
    request,
  }) => {
    const title = unique("Estudar para a certificação");
    await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);
    const titleText = toggle.locator(".pdi-act-title");
    const slot = card(page, title).locator(".pdi-act-menu");

    const [a0, t0, s0] = [await box(arrow(toggle)), await box(titleText), await box(slot)];
    await expect(actionMenu(page, title)).toHaveCount(0); // recolhida: pontinhos fora do leitor e do Tab
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await settle(page, title);
    const [a1, t1, s1, m1] = [
      await box(arrow(toggle)),
      await box(titleText),
      await box(slot),
      await box(actionMenu(page, title)),
    ];

    expect(a1).toEqual(a0); // a seta não sai do lugar
    expect(t1).toEqual(t0); // o título não se mexe nem muda de largura
    expect(s1).toEqual(s0); // o espaço dos pontinhos já existia fechado
    expect(m1.x + m1.width).toBeLessThanOrEqual(a1.x + 1); // pontinhos à esquerda da seta
    expect(Math.abs(m1.y + m1.height / 2 - (a1.y + a1.height / 2))).toBeLessThan(2); // na mesma linha
    expect(t1.x + t1.width).toBeLessThanOrEqual(m1.x + 1);
  });

  test("Critério 3 · uma seta só, em SVG de 20 px num alvo de 44 px, que só gira 180°", async ({ page, request }) => {
    const title = unique("Seta bonita");
    await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);
    await expect(toggle.locator("svg")).toHaveCount(1);
    await expect(toggle).not.toContainText(/[▾▴]/);
    const svg = await box(arrow(toggle));
    expect(Math.round(svg.width)).toBe(20);
    expect(Math.round(svg.height)).toBe(20);
    const circle = await box(toggle.locator(".pdi-chev"));
    expect(Math.round(circle.width)).toBe(44);
    expect(Math.round(circle.height)).toBe(44);
    const path = await toggle.locator("svg path").getAttribute("d");

    const rot = () => arrow(toggle).evaluate((el) => getComputedStyle(el).transform);
    expect(await rot()).toBe("none");
    await toggle.click();
    await expect.poll(rot).toBe("matrix(-1, 0, 0, -1, 0, 0)");
    expect(await toggle.locator("svg path").getAttribute("d")).toBe(path); // mesmo desenho, só girado
  });

  test("Critério 4 · abrir anima em ~260 ms e fechar em ~200 ms, passando por alturas intermediárias", async ({
    page,
    request,
  }) => {
    const title = unique("Anima suave");
    await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);
    const dur = () =>
      card(page, title)
        .locator(".pdi-act-body")
        .evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(await dur()).toMatch(/^0\.2s/);

    // Amostra a altura do miolo a cada quadro durante a abertura, dentro da página.
    const samples = await card(page, title).evaluate(async (el) => {
      const body = el.querySelector<HTMLElement>(".pdi-act-body") as HTMLElement;
      el.querySelector<HTMLButtonElement>(".pdi-act-toggle")?.click();
      const hs: number[] = [];
      const t0 = performance.now();
      while (performance.now() - t0 < 500) {
        await new Promise((r) => requestAnimationFrame(r));
        hs.push(body.getBoundingClientRect().height);
      }
      return hs;
    });
    const full = samples.at(-1) ?? 0;
    expect(full).toBeGreaterThan(40);
    expect(
      samples.some((h) => h > 1 && h < full - 1),
      `alturas: ${samples.join(",")}`,
    ).toBe(true);
    for (let i = 1; i < samples.length; i++) expect(samples[i]).toBeGreaterThanOrEqual((samples[i - 1] ?? 0) - 0.5); // sem pulo para trás
    expect(await dur()).toMatch(/^0\.26s/);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect.poll(() => bodyHeight(page, title)).toBe(0);
  });

  test("Critério 4 · com 'reduzir movimento', abre e fecha na hora e a seta já aparece virada", async ({
    page,
    request,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const title = unique("Sem movimento");
    await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);

    const right = await card(page, title).evaluate(async (el) => {
      const body = el.querySelector<HTMLElement>(".pdi-act-body") as HTMLElement;
      const svg = el.querySelector("svg") as SVGElement;
      el.querySelector<HTMLButtonElement>(".pdi-act-toggle")?.click();
      await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => requestAnimationFrame(r));
      const opened = { h: body.getBoundingClientRect().height, rot: getComputedStyle(svg).transform };
      el.querySelector<HTMLButtonElement>(".pdi-act-toggle")?.click();
      await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => requestAnimationFrame(r));
      return { opened, closedH: body.getBoundingClientRect().height, dur: getComputedStyle(body).transitionDuration };
    });
    expect(right.opened.h).toBeGreaterThan(40);
    expect(right.opened.rot).toBe("matrix(-1, 0, 0, -1, 0, 0)");
    expect(right.closedH).toBe(0);
    expect(right.dur).toMatch(/^0s/);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  test("Critério 5 · fechada, Tab pula o miolo e os pontinhos; aberta, Tab passa pelos pontinhos e pela situação", async ({
    page,
    request,
  }) => {
    const title = unique("Tab no miolo");
    await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);
    const situation = page.getByRole("group", { name: `Situação de ${title}`, exact: true });
    const inCard = () =>
      card(page, title).evaluate((el) => el.contains(document.activeElement) && document.activeElement?.className);

    await toggle.focus();
    await page.keyboard.press("Tab");
    expect(await inCard()).toBe(false); // nada do miolo nem dos pontinhos recebe foco
    await expect(situation).toHaveCount(0);

    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toBeFocused(); // abrir não tira o foco do botão
    await page.keyboard.press("Tab");
    await expect(actionMenu(page, title)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(situation.getByRole("button", { name: "A fazer", exact: true })).toBeFocused();

    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
    await expect(situation).toHaveCount(0);
    await expect(toggle).toHaveAttribute("aria-controls", /pdi-act-body-/);
  });

  test("Critério 5 · mudar a situação mantém o cartão aberto, sem reanimar", async ({ page, request }) => {
    const title = unique("Segue aberto");
    await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);
    await toggle.click();
    await settle(page, title);
    const h = await bodyHeight(page, title);
    await page
      .getByRole("group", { name: `Situação de ${title}`, exact: true })
      .getByRole("button", { name: "Em andamento", exact: true })
      .click();
    await expect(
      page.getByRole("group", { name: `Situação de ${title}`, exact: true }).getByRole("button", {
        name: "Em andamento",
        exact: true,
      }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(await bodyHeight(page, title)).toBeGreaterThanOrEqual(h - 1);
  });

  test("Critério 6 · 390 px: sem rolagem lateral, alvos de 44 px e título longo quebra sem mexer na seta", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const title = unique(`Ação com um título bem comprido para quebrar a linha ${"x".repeat(30)}`);
    await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);
    const rel = async () => {
      const [a, c] = [await box(arrow(toggle)), await box(card(page, title))];
      return { x: a.x - c.x, y: a.y - c.y, width: a.width, height: a.height }; // relativa ao cartão (a página pode rolar)
    };
    const r0 = await rel();
    await toggle.click();
    await settle(page, title);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    for (const l of [toggle.locator(".pdi-chev"), actionMenu(page, title)]) {
      const b = await box(l);
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.x + b.width).toBeLessThanOrEqual(390);
    }
    expect(await rel()).toEqual(r0);
    const t = await box(toggle.locator(".pdi-act-title"));
    expect(t.height).toBeGreaterThan(30); // quebrou em mais de uma linha
    const c1 = await box(card(page, title));
    expect(r0.y).toBeLessThan(t.y - c1.y + 30); // seta alinhada à 1ª linha (relativo ao cartão: a página pode rolar ao abrir)
  });
});
