// Ticket 501 · Bordas do Tester: capturas (fechado, meio, aberto), teclado na seta e no menu, abre/fecha rápido,
// título muito longo em 390 px, Ação atrasada e Feita, mudar a situação e editar com o cartão aberto, Objetivo igual.
import { type APIRequestContext, expect, type Locator, type Page, test } from "@playwright/test";
import { actionMenu, actionToggle, goalMenu, resetPdi } from "./pdi-compat.ts";

const TZ = "America/Sao_Paulo";
const dayIn = (d: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + d * 86_400_000));
const unique = (label: string) => `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const SHOTS = ".tmp/tester-501";

let origin = "";
async function seed(request: APIRequestContext, title: string, opts: { due?: string; goal?: string } = {}) {
  const goal = opts.goal ?? unique("Objetivo T");
  const g = await request.post("/api/pdi/goals", { data: { term: "short", text: goal }, headers: { origin } });
  expect(g.status()).toBe(201);
  const goalId = ((await g.json()) as { id: number }).id;
  const a = await request.post("/api/pdi/actions", {
    data: { goalId, title, dueDate: opts.due ?? dayIn(30) },
    headers: { origin },
  });
  expect(a.status(), await a.text()).toBe(201);
  return { goal, actionId: ((await a.json()) as { id: number }).id };
}
async function openPdi(page: Page) {
  await page.goto("/#pdi");
  await expect(page.getByRole("heading", { level: 1, name: "Seu PDI", exact: true })).toBeVisible();
}
const card = (page: Page, title: string) =>
  actionToggle(page, title).locator('xpath=ancestor::div[contains(concat(" ", @class, " "), " pdi-act ")][1]');
const rect = async (l: Locator) => {
  const b = await l.boundingBox();
  expect(b).not.toBeNull();
  return b as { x: number; y: number; width: number; height: number };
};
/** Posição relativa ao cartão (a página pode rolar). */
async function rel(c: Locator, l: Locator) {
  const [cb, lb] = [await rect(c), await rect(l)];
  return { x: Math.round(lb.x - cb.x), y: Math.round(lb.y - cb.y), w: Math.round(lb.width), h: Math.round(lb.height) };
}
const bodyH = (c: Locator) => c.locator(".pdi-act-body").evaluate((el) => el.getBoundingClientRect().height);
async function settled(c: Locator) {
  let last = -1;
  await expect
    .poll(async () => {
      const h = await bodyH(c);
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

test.describe("501 Tester", () => {
  test("Capturas fechado / meio / aberto: seta parada, pontinhos à esquerda dela, Objetivo igual", async ({
    page,
    request,
  }) => {
    const title = unique("Captura");
    const { goal } = await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);
    const c = card(page, title);
    const chev = toggle.locator(".pdi-chev");
    const gm = goalMenu(page, goal);
    const g0 = await rect(gm);

    await c.screenshot({ path: `${SHOTS}/1-fechado.png` });
    const a0 = await rel(c, chev);
    await toggle.click();
    await page.waitForTimeout(110); // meio da animação de 260 ms
    const mid = await bodyH(c);
    await c.screenshot({ path: `${SHOTS}/2-meio.png`, animations: "allow" });
    const aMid = await rel(c, chev);
    await settled(c);
    await c.screenshot({ path: `${SHOTS}/3-aberto.png` });
    const a1 = await rel(c, chev);
    const full = await bodyH(c);
    await page
      .locator(".pdi-goal")
      .first()
      .screenshot({ path: `${SHOTS}/4-objetivo.png` });

    expect(mid, "no meio a altura é intermediária").toBeGreaterThan(0);
    expect(mid).toBeLessThan(full);
    expect(aMid).toEqual(a0);
    expect(a1).toEqual(a0);
    const dots = await rel(c, actionMenu(page, title));
    expect(dots.x + dots.w, "pontinhos à esquerda da seta").toBeLessThanOrEqual(a1.x);
    expect(Math.abs(dots.y + dots.h / 2 - (a1.y + a1.h / 2)), "mesma linha").toBeLessThan(4);
    expect(await rect(gm), "Objetivo não mexe").toEqual(g0);
  });

  test("Teclado: Enter e Espaço na seta; Esc no menu com o cartão aberto volta aos pontinhos e o cartão fica aberto", async ({
    page,
    request,
  }) => {
    const title = unique("Teclado");
    await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press(" ");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press(" ");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await expect(actionMenu(page, title)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(actionMenu(page, title)).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  test("Abrir e fechar rápido várias vezes termina no estado certo, sem seta torta nem miolo preso", async ({
    page,
    request,
  }) => {
    const title = unique("Rapido");
    await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);
    const c = card(page, title);
    const a0 = await rel(c, toggle.locator(".pdi-chev"));
    for (let i = 0; i < 7; i++) await toggle.click({ delay: 0 });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await settled(c);
    expect(await bodyH(c)).toBeGreaterThan(20);
    await expect(c.getByRole("button", { name: "Feita", exact: true })).toBeVisible();
    for (let i = 0; i < 6; i++) await toggle.click({ delay: 0 });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await toggle.click();
    await settled(c);
    expect(await bodyH(c)).toBe(0);
    expect(await rel(c, toggle.locator(".pdi-chev"))).toEqual(a0);
    // Fechado, o miolo sai do Tab: depois da seta vem algo fora do cartão.
    await toggle.focus();
    await page.keyboard.press("Tab");
    const inside = await c.evaluate((el) => el.contains(document.activeElement));
    expect(inside).toBe(false);
  });

  test("390 px com título muito longo: sem rolagem lateral, seta e pontinhos dentro do cartão e de 44 px", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const title = unique(`Título enorme ${"palavra ".repeat(20)}fim`);
    await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);
    const c = card(page, title);
    const a0 = await rel(c, toggle.locator(".pdi-chev"));
    await toggle.click();
    await settled(c);
    await c.screenshot({ path: `${SHOTS}/5-390-longo.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const cb = await rect(c);
    for (const l of [toggle.locator(".pdi-chev"), actionMenu(page, title)]) {
      const b = await rect(l);
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.x + b.width).toBeLessThanOrEqual(cb.x + cb.width + 1);
    }
    expect(await rel(c, toggle.locator(".pdi-chev"))).toEqual(a0);
  });

  test("Atrasada e Feita com o cartão aberto: muda a situação, continua aberto e a seta não mexe", async ({
    page,
    request,
  }) => {
    const title = unique("Atrasada");
    await seed(request, title, { due: dayIn(-3) });
    await openPdi(page);
    const toggle = actionToggle(page, title);
    await expect(toggle).toHaveAccessibleName(/, Atrasada$/);
    const c = card(page, title);
    const a0 = await rel(c, toggle.locator(".pdi-chev"));
    await toggle.click();
    await settled(c);
    await expect(c.getByText("Atrasada", { exact: true })).toBeVisible();
    await c.getByRole("button", { name: "Feita", exact: true }).click();
    await expect(c.getByRole("button", { name: "Feita", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await c.screenshot({ path: `${SHOTS}/6-feita-aberta.png` });
    expect(await rel(c, toggle.locator(".pdi-chev"))).toEqual(a0);
  });

  test("Editar com o cartão aberto: salva, o foco volta aos pontinhos e a seta continua no lugar", async ({
    page,
    request,
  }) => {
    const title = unique("Editar aberta");
    await seed(request, title);
    await openPdi(page);
    const toggle = actionToggle(page, title);
    const c = card(page, title);
    const a0 = await rel(c, toggle.locator(".pdi-chev"));
    await toggle.click();
    await settled(c);
    await actionMenu(page, title).click();
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click();
    const field = page.getByLabel("Ação", { exact: true });
    await expect(field).toHaveValue(title);
    const novo = `${title} v2`;
    await field.fill(novo);
    await page.getByRole("button", { name: "Salvar Ação", exact: true }).click();
    await expect(actionToggle(page, novo)).toBeVisible();
    await expect(actionMenu(page, novo)).toBeFocused();
    const c2 = card(page, novo);
    await settled(c2);
    expect(await rel(c2, actionToggle(page, novo).locator(".pdi-chev"))).toEqual(a0);
  });
});
