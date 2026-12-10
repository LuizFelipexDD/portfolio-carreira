// Ticket 503 · Bordas do Tester: servidor de produção (o E2E roda vite build + node) serve /theme.js como script e
// sem violar a CSP; localStorage inválido ou bloqueado; computador muda com o app aberto; teclado e 390 px no menu;
// menus do PDI e das listas no Escuro; capturas do Escuro em todas as telas (.tmp/tester-503) com checagem de contraste.
import { expect, type Page, test } from "@playwright/test";

const SHOTS = ".tmp/tester-503";
const TZ = "America/Sao_Paulo";
const dayIn = (d: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + d * 86_400_000));
const unique = (l: string) => `${l} ${Math.random().toString(36).slice(2, 7)}`;
const themeBtn = (page: Page) => page.getByRole("button", { name: /^Tema: / });
const radio = (page: Page, name: string) => page.getByRole("menuitemradio", { name, exact: true });
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);

/** Junta violações da CSP (script inline bloqueado etc.) desde o início da página. */
async function watchCsp(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  return () => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
}

test.describe("503 Tester", () => {
  test("Produção: /theme.js 200 como script, CSP sem 'unsafe-inline', tema aplicado e mantido ao recarregar", async ({
    page,
    request,
  }) => {
    const js = await request.get("/theme.js");
    expect(js.status()).toBe(200);
    expect(js.headers()["content-type"]).toMatch(/javascript/);
    const html = await request.get("/");
    const csp = html.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toContain("unsafe-inline");
    expect(await html.text()).toMatch(/<script src="\/theme\.js"><\/script>/);

    const violations = await watchCsp(page);
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/#painel");
    await themeBtn(page).click();
    await radio(page, "Escuro").click();
    expect(await theme(page)).toBe("dark");
    await page.reload();
    expect(await theme(page)).toBe("dark");
    await expect(themeBtn(page)).toHaveAccessibleName("Tema: Escuro");
    expect(await violations()).toEqual([]);
    expect(errors.filter((e) => /Content Security|theme/i.test(e))).toEqual([]);
  });

  test("localStorage com valor inválido segue o computador e marca Automático", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("theme", "roxo"));
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/#painel");
    expect(await theme(page)).toBe("dark");
    await expect(themeBtn(page)).toHaveAccessibleName("Tema: Automático");
    await themeBtn(page).click();
    await expect(radio(page, "Automático (igual ao computador)")).toHaveAttribute("aria-checked", "true");
  });

  // D-03 · baixa: sem localStorage, escolher Escuro muda o rótulo para "Tema: Escuro", mas a tela segue o computador
  // (theme.js relê o armazenamento, que falha, e cai no Automático). Reativar como test() quando corrigido.
  test.fail("localStorage bloqueado: a tela abre, segue o computador e a troca vale na visita", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("bloqueado", "SecurityError");
        },
      });
    });
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/#entregas");
    await expect(page.getByRole("heading", { level: 1, name: "Entregas" })).toBeVisible();
    expect(await theme(page)).toBe("light");
    await themeBtn(page).click();
    await radio(page, "Escuro").click();
    expect(await theme(page)).toBe("dark");
    await expect(themeBtn(page)).toHaveAccessibleName("Tema: Escuro");
    expect(pageErrors).toEqual([]);
  });

  test("Computador muda com o app aberto: Automático acompanha; Claro escolhido não acompanha", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/#pdi");
    expect(await theme(page)).toBe("light");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => theme(page)).toBe("dark");
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(() => theme(page)).toBe("light");
    await themeBtn(page).click();
    await radio(page, "Claro").click();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(200);
    expect(await theme(page)).toBe("light");
    await themeBtn(page).click();
    await radio(page, "Automático (igual ao computador)").click();
    await expect.poll(() => theme(page)).toBe("dark");
  });

  test("Teclado no menu de tema: foco na marcada, setas, Enter escolhe e volta ao botão; Esc não troca; 390 px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/#painel");
    const btn = themeBtn(page);
    const b = await btn.boundingBox();
    expect(b && b.width >= 44 && b.height >= 44 && b.x + b.width <= 390).toBe(true);
    await btn.focus();
    await page.keyboard.press("Enter");
    await expect(radio(page, "Automático (igual ao computador)")).toBeFocused();
    const menuBox = await page.getByRole("menu").boundingBox();
    expect(menuBox && menuBox.x >= 0 && menuBox.x + menuBox.width <= 390).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(radio(page, "Escuro")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(btn).toBeFocused();
    expect(await theme(page)).toBe("light");
    await page.keyboard.press(" ");
    await page.keyboard.press("ArrowUp"); // dá a volta até Escuro
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(btn).toBeFocused();
    await expect(btn).toHaveAccessibleName("Tema: Escuro");
    expect(await theme(page)).toBe("dark");
  });

  test("No Escuro, PDI e listas continuam com seus menus Editar/Excluir (sem itens de tema)", async ({
    page,
    request,
    baseURL,
  }) => {
    const origin = baseURL ?? "";
    const ent = unique("Entrega escura");
    expect(
      (await request.post("/api/deliveries", { data: { date: dayIn(0), title: ent }, headers: { origin } })).status(),
    ).toBe(201);
    const goal = unique("Objetivo escuro");
    const g = await request.post("/api/pdi/goals", { data: { term: "short", text: goal }, headers: { origin } });
    expect(g.status()).toBe(201);
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    for (const [hash, name] of [
      ["#entregas", `Opções da Entrega ${ent}`],
      ["#pdi", `Opções do Objetivo ${goal}`],
    ] as const) {
      await page.goto(`/${hash}`);
      await page.getByRole("button", { name, exact: true }).click();
      await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(["Editar", "Excluir"]);
      await expect(page.getByRole("menuitemradio")).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("button", { name, exact: true })).toBeFocused();
    }
  });

  test("Capturas do Escuro em todas as telas; nenhum texto visível abaixo de 4,5:1 (3:1 se grande)", async ({
    page,
    request,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const origin = baseURL ?? "";
    const h = { origin };
    const ent = unique("Entrega no escuro");
    const e = await request.post("/api/deliveries", { data: { date: dayIn(0), title: ent }, headers: h });
    const entId = ((await e.json()) as { id: number }).id;
    expect(
      (
        await request.post("/api/feedbacks", {
          data: { date: dayIn(0), said: unique("Feedback escuro") },
          headers: h,
        })
      ).status(),
    ).toBe(201);
    await request.post("/api/outcomes", {
      data: { date: dayIn(0), description: unique("Resultado escuro"), deliveryIds: [entId] },
      headers: h,
    });
    await request.post("/api/courses", { data: { name: unique("Curso escuro"), status: "in_progress" }, headers: h });
    const g = await request.post("/api/pdi/goals", {
      data: { term: "short", text: unique("Objetivo escuro") },
      headers: h,
    });
    const goalId = ((await g.json()) as { id: number }).id;
    const late = unique("Acao atrasada");
    await request.post("/api/pdi/actions", { data: { goalId, title: late, dueDate: dayIn(-3) }, headers: h });
    const lixo = unique("Entrega na lixeira");
    const l = await request.post("/api/deliveries", { data: { date: dayIn(0), title: lixo }, headers: h });
    await request.delete(`/api/deliveries/${((await l.json()) as { id: number }).id}`, { data: {}, headers: h });

    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    const low: string[] = [];
    const check = async (where: string) => {
      const bad = await page.evaluate(() => {
        const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
        const lum = ([r, g, b]: number[]) =>
          [r, g, b]
            .map((v) => (v ?? 0) / 255)
            .map((s) => (s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4))
            .reduce((a, v, i) => a + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
        const bgOf = (el: Element | null): number[] => {
          for (let n = el; n; n = n.parentElement) {
            const c = parse(getComputedStyle(n).backgroundColor);
            if (c.length >= 3 && (c[3] ?? 1) > 0.9) return c;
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
          const [a, b] = [lum(fg), lum(bgOf(el))].sort((x, y) => y - x);
          const ratio = ((a ?? 0) + 0.05) / ((b ?? 0) + 0.05);
          const size = Number.parseFloat(cs.fontSize);
          const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
          if (ratio < (large ? 3 : 4.5)) out.push(`"${t.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}`);
        }
        return out;
      });
      for (const b of bad) low.push(`${where}: ${b}`);
    };
    const shot = async (name: string) => {
      await page.waitForTimeout(350);
      await check(name);
      await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
    };

    for (const s of ["painel", "entregas", "feedbacks", "resultados", "cursos", "lixeira"]) {
      await page.goto(`/#${s}`);
      await expect.poll(() => theme(page)).toBe("dark");
      await shot(s);
    }
    await page.goto("/#painel");
    const mes = page.locator("main").getByRole("button", { expanded: false }).first();
    if (await mes.count()) {
      await mes.click();
      await shot("painel-mes-aberto");
    }
    await page.goto("/#pdi");
    const toggle = page.getByRole("button", { name: new RegExp(`^${late}`) });
    await toggle.click();
    await shot("pdi-atrasada-aberta");
    await page.getByRole("button", { name: `Opções da Ação ${late}`, exact: true }).focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await shot("foco-visivel");
    await page.goto("/#entregas");
    await page.getByRole("button", { name: `Opções da Entrega ${ent}`, exact: true }).click();
    await shot("menu");
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click();
    await shot("gaveta");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: `Opções da Entrega ${ent}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Excluir", exact: true }).click();
    await shot("confirmacao");
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();
    await page.route("**/api/deliveries/*", (r) =>
      r.request().method() === "DELETE" ? r.fulfill({ status: 500, body: "{}" }) : r.continue(),
    );
    await page.getByRole("button", { name: `Opções da Entrega ${ent}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Excluir", exact: true }).click();
    await page.getByRole("button", { name: "Apagar", exact: true }).click();
    await shot("erro-api-toast");

    test.info().annotations.push({ type: "contraste", description: low.join(" | ") || "nenhum" });
    expect(low, low.join("\n")).toEqual([]);
  });
});
