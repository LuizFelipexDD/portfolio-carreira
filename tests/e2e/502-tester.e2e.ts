// Ticket 502 · Bordas do Tester: Excluir sem a seta (ArrowUp circular, Espaço, foco direto), Lixeira e Restaurar,
// Entrega ligada a Resultado, falha da API ao salvar, um menu por vez entre telas e o PDI com seus menus.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { actionMenu, expandAction, goalMenu } from "./pdi-compat.ts";
import { dots, type RecordKind } from "./records-menu.ts";

const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const in20 = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + 20 * 86_400_000));
const unique = (label: string) => `${Math.random().toString(36).slice(2, 7)} T ${label}`.slice(0, 24);

type Kind = {
  kind: RecordKind;
  hash: string;
  path: string;
  trash: string;
  body: (t: string) => Record<string, unknown>;
};
const KINDS: Kind[] = [
  {
    kind: "Entrega",
    hash: "entregas",
    path: "/api/deliveries",
    trash: "deliveries",
    body: (title) => ({ date: today, title }),
  },
  {
    kind: "Feedback",
    hash: "feedbacks",
    path: "/api/feedbacks",
    trash: "feedbacks",
    body: (said) => ({ date: today, said }),
  },
  {
    kind: "Resultado",
    hash: "resultados",
    path: "/api/outcomes",
    trash: "outcomes",
    body: (d) => ({ date: today, description: d }),
  },
  {
    kind: "Curso",
    hash: "cursos",
    path: "/api/courses",
    trash: "courses",
    body: (name) => ({ name, status: "in_progress" }),
  },
];

async function create(request: APIRequestContext, baseURL: string, k: Kind, title: string) {
  const res = await request.post(k.path, { data: k.body(title), headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number };
}
const item = (page: Page, name: "Editar" | "Excluir") => page.getByRole("menuitem", { name, exact: true });
const confirmBox = (page: Page) => page.getByRole("alertdialog");

for (const k of KINDS) {
  test.describe(`502 Tester · ${k.kind}`, () => {
    test("Excluir sem ArrowDown: ArrowUp dá a volta + Enter, Espaço no item, foco direto + Enter", async ({
      page,
      request,
      baseURL,
    }) => {
      const title = unique(`SemSeta ${k.kind}`);
      await create(request, baseURL ?? "", k, title);
      await page.goto(`/#${k.hash}`);
      const d = dots(page, k.kind, title);

      // Home/End não existem no menu do PDI (401) e também não aqui: mesmo comportamento, fora do critério.
      await d.focus();
      await page.keyboard.press("Enter");
      await expect(item(page, "Editar")).toBeFocused();
      await page.keyboard.press("ArrowUp"); // circular: do primeiro para o último
      await expect(item(page, "Excluir")).toBeFocused();
      await page.keyboard.press("ArrowDown"); // e de volta
      await expect(item(page, "Editar")).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("Enter");
      await expect(confirmBox(page)).toBeVisible();
      await confirmBox(page).getByRole("button", { name: "Cancelar", exact: true }).click();
      await expect(d).toBeFocused();

      // Espaço no item Excluir também escolhe.
      await page.keyboard.press(" ");
      await page.keyboard.press("ArrowUp");
      await expect(item(page, "Excluir")).toBeFocused();
      await page.keyboard.press(" ");
      await expect(confirmBox(page)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(confirmBox(page)).toBeHidden();
      await expect(d).toBeFocused();

      // Clique abre e Enter direto no Excluir (sem seta): foco no item e Enter.
      await d.click();
      await item(page, "Excluir").focus();
      await page.keyboard.press("Enter");
      await expect(confirmBox(page)).toBeVisible();
      await confirmBox(page).getByRole("button", { name: "Cancelar", exact: true }).click();
    });

    test("Critério 7 · excluir manda à Lixeira; Restaurar é botão e a linha volta com os pontinhos", async ({
      page,
      request,
      baseURL,
    }) => {
      const title = unique(`Lixo ${k.kind}`);
      await create(request, baseURL ?? "", k, title);
      await page.goto(`/#${k.hash}`);
      await dots(page, k.kind, title).click();
      await item(page, "Excluir").click();
      await confirmBox(page).getByRole("button", { name: "Apagar", exact: true }).click();
      await expect(dots(page, k.kind, title)).toHaveCount(0);

      await page.goto("/#lixeira");
      const restore = page.getByRole("button", { name: `Restaurar ${title}`, exact: true });
      await expect(restore).toBeVisible();
      await expect(page.locator("main").getByRole("button", { name: new RegExp(`^Opções .*${title}`) })).toHaveCount(0);
      await restore.click();
      await expect(restore).toHaveCount(0);

      await page.goto(`/#${k.hash}`);
      await expect(dots(page, k.kind, title)).toBeVisible();
      await dots(page, k.kind, title).click();
      await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(["Editar", "Excluir"]);
    });

    // D-02 (achado do Tester, anterior ao 502): a gaveta mostra o alerta, mas o foco cai no body.
    // Visto também no commit 4b5e155^ (botão "Editar" antigo); a gaveta não mudou no 502. Intermitente (Feedback às vezes
    // passa), por isso fixme e não test.fail: reativar quando o D-02 for corrigido.
    test.fixme("Critério 5 · se a API falha ao salvar a edição, o foco não cai no body e a linha fica", async ({
      page,
      request,
      baseURL,
    }) => {
      const title = unique(`FalhaSalv ${k.kind}`);
      await create(request, baseURL ?? "", k, title);
      await page.goto(`/#${k.hash}`);
      await page.route(`**${k.path}/*`, (route) =>
        ["PUT", "PATCH"].includes(route.request().method())
          ? route.fulfill({ status: 500, body: "{}" })
          : route.continue(),
      );
      await dots(page, k.kind, title).click();
      await item(page, "Editar").click();
      const drawer = page.getByRole("dialog");
      await drawer.getByRole("button", { name: "Salvar alterações", exact: true }).click();
      await expect.poll(() => page.evaluate(() => document.activeElement?.tagName ?? "")).not.toBe("BODY");
      if (await drawer.isVisible()) await page.keyboard.press("Escape");
      await expect(dots(page, k.kind, title)).toBeVisible();
    });
  });
}

test("Critério 2 · Entrega ligada: Cancelar não apaga; Apagar mantém o Resultado e o aviso some da Entrega", async ({
  page,
  request,
  baseURL,
}) => {
  const origin = baseURL ?? "";
  const title = unique("Ligada T");
  const outcome = unique("Res da ligada T");
  const { id } = await create(request, origin, KINDS[0] as Kind, title);
  const res = await request.post("/api/outcomes", {
    data: { date: today, description: outcome, deliveryIds: [id] },
    headers: { origin },
  });
  expect(res.status()).toBe(201);
  await page.goto("/#entregas");
  await dots(page, "Entrega", title).click();
  await item(page, "Excluir").click();
  await expect(confirmBox(page)).toContainText("Ela está ligada a 1 Resultado");
  await confirmBox(page).getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(dots(page, "Entrega", title)).toBeFocused();
  await dots(page, "Entrega", title).click();
  await item(page, "Excluir").click();
  await confirmBox(page).getByRole("button", { name: "Apagar", exact: true }).click();
  await expect(dots(page, "Entrega", title)).toHaveCount(0);
  await page.goto("/#resultados");
  await expect(dots(page, "Resultado", outcome)).toBeVisible();
});

test("Critério 3 · Tab sai do menu e fecha; trocar de tela não deixa menu aberto", async ({
  page,
  request,
  baseURL,
}) => {
  const title = unique("Tab");
  await create(request, baseURL ?? "", KINDS[0] as Kind, title);
  await page.goto("/#entregas");
  await dots(page, "Entrega", title).click();
  await expect(page.getByRole("menu")).toBeVisible();
  // Como no PDI (401): Tab passa por Editar e Excluir e, ao sair, o menu fecha.
  for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await dots(page, "Entrega", title).click();
  await page.goto("/#cursos");
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("PDI continua com os menus de Objetivo e Ação (Editar e Excluir)", async ({ page, request, baseURL }) => {
  const origin = baseURL ?? "";
  const goal = unique("Obj PDI T");
  const action = unique("Acao PDI T");
  const g = await request.post("/api/pdi/goals", { data: { term: "long", text: goal }, headers: { origin } });
  expect(g.status()).toBe(201);
  const goalId = ((await g.json()) as { id: number }).id;
  const a = await request.post("/api/pdi/actions", {
    data: { goalId, title: action, dueDate: in20 },
    headers: { origin },
  });
  expect(a.status()).toBe(201);
  await page.goto("/#pdi");
  await expandAction(page, action);
  for (const trigger of [goalMenu(page, goal), actionMenu(page, action)]) {
    await expect(trigger).toBeVisible();
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(["Editar", "Excluir"]);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
  await expandAction(page, action);
  await actionMenu(page, action).click();
  await item(page, "Editar").click();
  await expect(page.getByLabel("Ação", { exact: true })).toHaveValue(action); // edição no próprio cartão
});
