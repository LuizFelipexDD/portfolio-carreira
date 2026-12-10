// Ticket 503 · Tema Automático / Claro / Escuro: botão de 44 px "Tema", menu marcável (regras do CardMenu),
// escolha guardada no navegador sem piscar, segue o computador, troca sem animar, contraste AA e 390 px.
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

const themeBtn = (page: Page) => page.getByRole("button", { name: /^Tema: / });
const item = (page: Page, name: string) => page.getByRole("menuitemradio", { name, exact: true });
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);
const metaColor = (page: Page) =>
  page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute("content"));

async function openApp(page: Page, hash = "#painel") {
  await page.goto(`/${hash}`);
  await expect(themeBtn(page)).toBeVisible();
}

/** Contraste WCAG entre duas cores "rgb(r, g, b)" calculadas pelo navegador. */
function contrast(a: string, b: string) {
  const lum = (c: string) => {
    const [r, g, bl] = (c.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => {
      const s = Number(v) / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (bl ?? 0);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

test.describe("503 · tema", () => {
  test("1 e 7 · botão de 44 px e menu marcável com teclado, Esc e foco", async ({ page }) => {
    await openApp(page);
    const btn = themeBtn(page);
    await expect(btn).toHaveAccessibleName("Tema: Automático");
    await expect(btn).toHaveAttribute("aria-haspopup", "menu");
    await expect(btn).toHaveAttribute("aria-expanded", "false");
    const b = await btn.boundingBox();
    expect(b?.width).toBeGreaterThanOrEqual(44);
    expect(b?.height).toBeGreaterThanOrEqual(44);

    await btn.focus();
    await page.keyboard.press("Enter");
    await expect(btn).toHaveAttribute("aria-expanded", "true");
    const names = await page.getByRole("menuitemradio").allTextContents();
    expect(names.map((n) => n.replace("✓", "").trim())).toEqual([
      "Automático (igual ao computador)",
      "Claro",
      "Escuro",
    ]);
    await expect(item(page, "Automático (igual ao computador)")).toHaveAttribute("aria-checked", "true");
    await expect(item(page, "Claro")).toHaveAttribute("aria-checked", "false");
    // O foco abre na opção marcada; setas andam em volta.
    await expect(item(page, "Automático (igual ao computador)")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(item(page, "Claro")).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect(item(page, "Escuro")).toBeFocused();
    // Esc fecha e devolve o foco ao botão.
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(btn).toBeFocused();

    // Escolher aplica na hora, fecha e devolve o foco; sem aviso.
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(btn).toBeFocused();
    await expect(btn).toHaveAccessibleName("Tema: Escuro");
    expect(await theme(page)).toBe("dark");
    await expect(page.getByRole("status").filter({ hasText: /tema/i })).toHaveCount(0);
    await btn.click();
    await expect(item(page, "Escuro")).toHaveAttribute("aria-checked", "true");
    await expect(item(page, "Escuro")).toContainText("✓");
    // Clique fora fecha.
    await page.mouse.click(5, 600);
    await expect(page.getByRole("menu")).toHaveCount(0);
  });

  test("2 · no Escuro todas as telas usam as cores escuras", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    for (const hash of ["#painel", "#pdi", "#entregas", "#lixeira"]) {
      await openApp(page, hash);
      expect(await theme(page)).toBe("dark");
      const colors = await page.evaluate(() => {
        const s = getComputedStyle(document.body);
        const h1 = document.querySelector("h1");
        return { bg: s.backgroundColor, ink: h1 ? getComputedStyle(h1).color : s.color };
      });
      expect(colors.bg).toBe("rgb(28, 25, 22)");
      expect(contrast(colors.ink, colors.bg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(await metaColor(page)).toBe("#1c1916");
  });

  test("3 · Automático segue o computador, inclusive com o app aberto", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openApp(page);
    expect(await theme(page)).toBe("light");
    expect(await metaColor(page)).toBe("#f7f3ec");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => theme(page)).toBe("dark");
    expect(await metaColor(page)).toBe("#1c1916");
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(() => theme(page)).toBe("light");
    // Com escolha fixa, o computador não manda.
    await themeBtn(page).click();
    await item(page, "Escuro").click();
    await page.emulateMedia({ colorScheme: "light" });
    expect(await theme(page)).toBe("dark");
  });

  test("4 · a escolha é guardada, sobrevive ao recarregar e não pisca", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    // Grava o tema no momento em que a folha de estilo entra: tem de já ser o escolhido.
    await page.addInitScript(() => {
      const w = window as Window & { __themeAtCss?: string };
      new MutationObserver((_, obs) => {
        if (document.querySelector('link[rel="stylesheet"]')) {
          w.__themeAtCss = document.documentElement.dataset.theme ?? "none";
          obs.disconnect();
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await openApp(page);
    await themeBtn(page).click();
    await item(page, "Escuro").click();
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");
    await page.reload();
    await expect(themeBtn(page)).toHaveAccessibleName("Tema: Escuro");
    expect(await page.evaluate(() => (window as Window & { __themeAtCss?: string }).__themeAtCss)).toBe("dark");
    // O script de tema vem antes do CSS no <head>.
    const order = await page.evaluate(() => {
      const els = [...document.head.querySelectorAll('script[src], link[rel="stylesheet"]')];
      return els.map((e) => (e.tagName === "SCRIPT" ? (e as HTMLScriptElement).getAttribute("src") : "css"));
    });
    expect(order.indexOf("/theme.js")).toBeLessThan(order.indexOf("css"));
    // Claro também fica; Automático apaga a chave.
    await themeBtn(page).click();
    await item(page, "Claro").click();
    await page.reload();
    expect(await theme(page)).toBe("light");
    await themeBtn(page).click();
    await item(page, "Automático (igual ao computador)").click();
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBeNull();
  });

  test("5 · trocar de tema não anima as cores nem perde o texto digitado", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openApp(page);
    // A cor final do botão principal vale já no mesmo instante da troca (sem transição).
    const rec = await page.evaluate(() => {
      const el = document.querySelector(".rec") as HTMLElement;
      const before = getComputedStyle(el).backgroundColor;
      localStorage.setItem("theme", "dark");
      (window as Window & { __applyTheme?: () => void }).__applyTheme?.();
      return { before, after: getComputedStyle(el).backgroundColor };
    });
    expect(rec.before).not.toBe(rec.after);
    expect(rec.after).toBe("rgb(224, 133, 90)");
    // Texto digitado na gaveta continua após a troca (o computador muda com o app em Automático).
    await page.evaluate(() => localStorage.removeItem("theme"));
    await page.getByRole("button", { name: "Novo registro" }).click();
    const field = page.getByRole("dialog").getByRole("textbox").first();
    await field.fill("Texto que não pode sumir");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => theme(page)).toBe("dark");
    await expect(field).toHaveValue("Texto que não pode sumir");
  });

  test("6 · contraste AA nos pares do design e foco visível nos dois temas", async ({ page }) => {
    for (const mode of ["light", "dark"] as const) {
      await openApp(page);
      await page.evaluate((m) => localStorage.setItem("theme", m), mode);
      await page.reload();
      await expect(themeBtn(page)).toBeVisible();
      expect(await theme(page)).toBe(mode);
      const pairs = await page.evaluate(() => {
        const probe = document.createElement("div");
        document.body.append(probe);
        const get = (fg: string, bg: string) => {
          probe.style.color = `var(${fg})`;
          probe.style.background = `var(${bg})`;
          const s = getComputedStyle(probe);
          return [s.color, s.backgroundColor];
        };
        const out = {
          "ink/bg": get("--ink", "--bg"),
          "ink/paper": get("--ink", "--paper"),
          "muted/paper": get("--muted", "--paper"),
          "muted/white": get("--muted", "--white"),
          "on-acc/acc": get("--on-acc", "--acc"),
          "on-ink/ink": get("--on-ink", "--ink"),
          "acc-d/paper": get("--acc-d", "--paper"),
          "err/paper": get("--err", "--paper"),
          "note-ink/note-bg": get("--note-ink", "--note-bg"),
        };
        probe.remove();
        return out;
      });
      for (const [name, [fg, bg]] of Object.entries(pairs)) {
        expect(contrast(fg ?? "", bg ?? ""), `${mode} ${name}`).toBeGreaterThanOrEqual(4.5);
      }
      // Foco visível: contorno no botão de tema ao chegar pelo teclado.
      await themeBtn(page).focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(themeBtn(page)).toBeFocused();
      const outline = await themeBtn(page).evaluate((el) => {
        const s = getComputedStyle(el);
        return { style: s.outlineStyle, width: Number.parseFloat(s.outlineWidth), color: s.outlineColor };
      });
      expect(outline.style).not.toBe("none");
      expect(outline.width).toBeGreaterThan(0);
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(contrast(outline.color, bg)).toBeGreaterThanOrEqual(3);
    }
  });

  test("8 · em 390 px o botão fica na linha da marca, sem rolagem lateral", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const mode of ["light", "dark"]) {
      await openApp(page);
      await page.evaluate((m) => localStorage.setItem("theme", m), mode);
      await page.reload();
      await expect(themeBtn(page)).toBeVisible();
      const btn = await themeBtn(page).boundingBox();
      const brand = await page.getByText("Portfólio de Carreira", { exact: true }).first().boundingBox();
      const rec = await page.getByRole("button", { name: "Novo registro" }).boundingBox();
      if (!btn || !brand || !rec) throw new Error("sem caixa");
      expect(btn.width).toBeGreaterThanOrEqual(44);
      expect(btn.height).toBeGreaterThanOrEqual(44);
      expect(btn.y).toBeLessThan(brand.y + brand.height);
      expect(btn.y + btn.height).toBeGreaterThan(brand.y);
      expect(rec.y).toBeGreaterThanOrEqual(btn.y + btn.height - 1);
      expect(btn.x + btn.width).toBeLessThanOrEqual(390);
      await themeBtn(page).click();
      const menu = await page.getByRole("menu").boundingBox();
      expect((menu?.x ?? -1) >= 0 && (menu?.x ?? 0) + (menu?.width ?? 0) <= 390).toBe(true);
      await page.keyboard.press("Escape");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  });

  test("9 · cores fixas viraram tokens no CSS do app", () => {
    const css = readFileSync("src/web/styles.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const fixed = css.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|(?<![-\w])(?:white|black)\b(?!-)/gi) ?? [];
    // Única exceção: a sombra interna do "Novo registro" apertado (preto translúcido, igual nos dois temas).
    expect(fixed).toEqual(["rgba(0, 0, 0, 0.22)"]);
  });
});
