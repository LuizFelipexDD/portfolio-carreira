// Ticket 502 · Menu de 3 pontinhos nas listas de Entregas, Feedbacks, Resultados e Cursos.
// Critérios 1 a 6: sem Editar/Apagar soltos, menu igual ao do PDI (401), nomes acessíveis, foco e 390 px.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { chooseByKeyboard, dots, type RecordKind } from "./records-menu.ts";

const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const unique = (label: string) => `${Math.random().toString(36).slice(2, 7)} ${label}`.slice(0, 24);

type Kind = { kind: RecordKind; hash: string; path: string; body: (t: string) => Record<string, unknown> };
const KINDS: Kind[] = [
  { kind: "Entrega", hash: "entregas", path: "/api/deliveries", body: (title) => ({ date: today, title }) },
  { kind: "Feedback", hash: "feedbacks", path: "/api/feedbacks", body: (said) => ({ date: today, said }) },
  { kind: "Resultado", hash: "resultados", path: "/api/outcomes", body: (d) => ({ date: today, description: d }) },
  { kind: "Curso", hash: "cursos", path: "/api/courses", body: (name) => ({ name, status: "in_progress" }) },
];

async function create(request: APIRequestContext, baseURL: string, k: Kind, title: string) {
  const res = await request.post(k.path, { data: k.body(title), headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number };
}
const menu = (page: Page) => page.getByRole("menu");
const item = (page: Page, name: "Editar" | "Excluir") => page.getByRole("menuitem", { name, exact: true });
const focusedTag = (page: Page) => page.evaluate(() => document.activeElement?.tagName ?? "");

for (const k of KINDS) {
  test.describe(`502 · ${k.kind}`, () => {
    test("Critérios 1 e 4 · sem Editar/Apagar soltos; pontinhos no canto superior direito com Editar e Excluir", async ({
      page,
      request,
      baseURL,
    }) => {
      const title = unique(`Linha ${k.kind}`);
      await create(request, baseURL ?? "", k, title);
      await page.goto(`/#${k.hash}`);
      const trigger = dots(page, k.kind, title);
      await expect(trigger).toBeVisible();
      await expect(trigger).toHaveAttribute("aria-haspopup", "menu");
      await expect(page.locator("main").getByRole("button", { name: /^(Editar|Apagar) / })).toHaveCount(0);

      const row = page.getByRole("listitem").filter({ has: trigger });
      const [r, b] = [await row.boundingBox(), await trigger.boundingBox()];
      expect(r && b).toBeTruthy();
      if (!r || !b) return;
      expect(r.x + r.width - (b.x + b.width), "encostado à direita").toBeLessThan(24);
      expect(b.y - r.y, "no alto da linha").toBeLessThan(24);

      await trigger.click();
      await expect(menu(page).getByRole("menuitem")).toHaveText(["Editar", "Excluir"]);
    });

    test("Critério 3 · abre com clique, Enter e Espaço; setas; Esc devolve o foco; clique fora fecha; só um aberto", async ({
      page,
      request,
      baseURL,
    }) => {
      const a = unique(`Menu A ${k.kind}`);
      const b = unique(`Menu B ${k.kind}`);
      await create(request, baseURL ?? "", k, a);
      await create(request, baseURL ?? "", k, b);
      await page.goto(`/#${k.hash}`);
      const da = dots(page, k.kind, a);
      const db = dots(page, k.kind, b);

      for (const key of ["Enter", " "]) {
        await da.focus();
        await page.keyboard.press(key);
        await expect(menu(page)).toBeVisible();
        await expect(item(page, "Editar")).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(item(page, "Excluir")).toBeFocused();
        await page.keyboard.press("ArrowUp");
        await expect(item(page, "Editar")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(menu(page)).toHaveCount(0);
        await expect(da).toBeFocused();
      }

      await da.click();
      await expect(da).toHaveAttribute("aria-expanded", "true");
      await db.click();
      await expect(menu(page)).toHaveCount(1);
      await expect(da).toHaveAttribute("aria-expanded", "false");
      await page.mouse.click(5, 5);
      await expect(menu(page)).toHaveCount(0);
    });

    test("Critério 3 · o menu aberto não é cortado pela linha nem pela lista", async ({ page, request, baseURL }) => {
      const title = unique(`Sem corte ${k.kind}`);
      await create(request, baseURL ?? "", k, title);
      await page.goto(`/#${k.hash}`);
      await dots(page, k.kind, title).click();
      const excluir = item(page, "Excluir");
      await excluir.scrollIntoViewIfNeeded();
      const box = await excluir.boundingBox();
      expect(box).not.toBeNull();
      if (!box) return;
      const hit = await page.evaluate(
        ({ x, y }) => document.elementFromPoint(x, y)?.closest('[role="menuitem"]')?.textContent ?? "",
        { x: box.x + box.width / 2, y: box.y + box.height / 2 },
      );
      expect(hit).toBe("Excluir");
    });

    test("Critérios 2 e 5 · Editar abre a gaveta e salvar devolve o foco aos pontinhos", async ({
      page,
      request,
      baseURL,
    }) => {
      const title = unique(`Editar ${k.kind}`);
      await create(request, baseURL ?? "", k, title);
      await page.goto(`/#${k.hash}`);
      await chooseByKeyboard(page, k.kind, title, "Editar");
      const drawer = page.getByRole("dialog");
      await expect(drawer).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(dots(page, k.kind, title)).toBeFocused();

      await chooseByKeyboard(page, k.kind, title, "Editar");
      await drawer.getByRole("button", { name: "Salvar alterações", exact: true }).click();
      await expect(drawer).toBeHidden();
      await expect(dots(page, k.kind, title)).toBeFocused();
    });

    test("Critérios 2 e 5 · Excluir abre a mesma confirmação; Cancelar volta aos pontinhos; apagar vai aos próximos", async ({
      page,
      request,
      baseURL,
    }) => {
      const stays = unique(`Fica ${k.kind}`);
      const gone = unique(`Sai ${k.kind}`);
      await create(request, baseURL ?? "", k, stays);
      await create(request, baseURL ?? "", k, gone);
      await page.goto(`/#${k.hash}`);

      await chooseByKeyboard(page, k.kind, gone, "Excluir");
      const confirm = page.getByRole("alertdialog");
      await expect(confirm).toContainText(gone);
      await expect(confirm).toContainText("Lixeira");
      if (k.kind !== "Entrega") await expect(confirm).toContainText(`Apagar o ${k.kind}?`);
      await expect(confirm.getByRole("button", { name: "Cancelar", exact: true })).toBeFocused();
      await confirm.getByRole("button", { name: "Cancelar", exact: true }).click();
      await expect(confirm).toBeHidden();
      await expect(dots(page, k.kind, gone)).toBeFocused();

      await chooseByKeyboard(page, k.kind, gone, "Excluir");
      await confirm.getByRole("button", { name: "Apagar", exact: true }).click();
      await expect(page.getByText(gone, { exact: true })).toHaveCount(0);
      await expect(dots(page, k.kind, stays)).toBeFocused();
    });

    test("Critério 5 · se a API falha ao apagar, o foco não cai no body", async ({ page, request, baseURL }) => {
      const title = unique(`Falha ${k.kind}`);
      await create(request, baseURL ?? "", k, title);
      await page.goto(`/#${k.hash}`);
      await page.route(`**${k.path}/*`, (route) =>
        route.request().method() === "DELETE" ? route.fulfill({ status: 500, body: "{}" }) : route.continue(),
      );
      await chooseByKeyboard(page, k.kind, title, "Excluir");
      await page.getByRole("alertdialog").getByRole("button", { name: "Apagar", exact: true }).click();
      await expect(page.getByRole("alertdialog")).toBeHidden();
      await expect(page.getByRole("status").filter({ hasText: /\S/ }).first()).toHaveText(
        "Não foi possível falar com o Portfólio de Carreira. Confira se ele está ligado e tente de novo.",
      ); // aviso do erro, em português
      await expect.poll(() => focusedTag(page)).not.toBe("BODY");
      await expect(dots(page, k.kind, title)).toBeVisible();
    });

    test("Critério 6 · 390 px: sem rolagem lateral e alvos de 44 px", async ({ page, request, baseURL }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const title = unique(`Celular ${k.kind} ${"x".repeat(40)}`);
      await create(request, baseURL ?? "", k, title);
      await page.goto(`/#${k.hash}`);
      await dots(page, k.kind, title).click();
      const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(noScroll).toBe(true);
      for (const loc of [dots(page, k.kind, title), item(page, "Editar"), item(page, "Excluir")]) {
        const box = await loc.boundingBox();
        expect(box).not.toBeNull();
        if (!box) return;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.x + box.width).toBeLessThanOrEqual(390);
      }
    });
  });
}

test("Critério 2 · Excluir Entrega ligada a Resultado mantém o aviso de hoje", async ({ page, request, baseURL }) => {
  const title = unique("Entrega ligada");
  const { id } = await create(request, baseURL ?? "", KINDS[0] as Kind, title);
  const res = await request.post("/api/outcomes", {
    data: { date: today, description: unique("Resultado da ligada"), deliveryIds: [id] },
    headers: { origin: baseURL ?? "" },
  });
  expect(res.status()).toBe(201);
  await page.goto("/#entregas");
  await chooseByKeyboard(page, "Entrega", title, "Excluir");
  await expect(page.getByRole("alertdialog")).toContainText(
    "Ela está ligada a 1 Resultado; ele continua, sem mostrar esta Entrega.",
  );
});
