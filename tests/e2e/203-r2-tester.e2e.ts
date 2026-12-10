// Ticket 203 · Reconferência do retrabalho 2 (Tester): a espera da contagem de Resultados antes de abrir a
// confirmação de apagar Entrega não pode deixar o teclado escapar, confirmar sem a contagem nem perder o foco.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { choose, chooseByKeyboard, dots } from "./records-menu.ts";

const TZ = "America/Sao_Paulo";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const unique = (label: string) => `${Math.random().toString(36).slice(2, 8)} ${label}`.slice(0, 26);
const SENTENCE = "Ela está ligada a 1 Resultado; ele continua, sem mostrar esta Entrega.";

async function delivery(request: APIRequestContext, baseURL: string, title: string, linked = false) {
  const res = await request.post("/api/deliveries", { data: { date: today, title }, headers: { origin: baseURL } });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: number };
  if (linked) {
    const o = await request.post("/api/outcomes", {
      data: { date: today, description: `R ${title}`, deliveryIds: [id] },
      headers: { origin: baseURL },
    });
    expect(o.status()).toBe(201);
  }
  return id;
}
async function slowCount(page: Page, ms: number, fail = false) {
  await page.route("**/api/outcomes/count**", async (route) => {
    await new Promise((s) => setTimeout(s, ms));
    if (fail) await route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
    else await route.continue();
  });
}
async function openDeliveries(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Entregas", exact: true }).click();
}
const del = (page: Page, title: string) => dots(page, "Entrega", title);
const confirmBox = (page: Page) => page.getByRole("alertdialog");
const exists = async (request: APIRequestContext, id: number) =>
  ((await (await request.get("/api/deliveries")).json()) as { id: number }[]).some((d) => d.id === id);

test.describe("203 · Reconferência 2 · espera da contagem", () => {
  test("Shift+Tab durante a espera: foco no 'Apagar' da confirmação; Cancelar devolve o foco ao botão de origem", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Shift Tab");
    await delivery(request, baseURL ?? "", title, true);
    await slowCount(page, 800);
    await openDeliveries(page);
    await chooseByKeyboard(page, "Entrega", title, "Excluir");
    await page.keyboard.press("Shift+Tab");
    await expect(confirmBox(page).getByRole("button", { name: "Apagar", exact: true })).toBeFocused();
    await expect(confirmBox(page)).toContainText(SENTENCE);
    await confirmBox(page).getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(del(page, title)).toBeFocused();
  });

  test("Enter várias vezes durante a espera não confirma; a Entrega continua", async ({ page, request, baseURL }) => {
    const title = unique("Enter repetido");
    const id = await delivery(request, baseURL ?? "", title, true);
    await slowCount(page, 1000);
    await openDeliveries(page);
    await chooseByKeyboard(page, "Entrega", title, "Excluir"); // 502: o 1º Enter agora escolhe Excluir no menu
    for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
    await page.keyboard.press(" ");
    await expect(confirmBox(page)).toContainText(SENTENCE);
    expect(await exists(request, id)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(confirmBox(page)).toBeHidden();
    await expect(del(page, title)).toBeFocused();
    expect(await exists(request, id)).toBe(true);
  });

  test("Esc durante a espera: a confirmação não abre depois, foco no botão de origem, e o teclado volta ao normal", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Esc na espera");
    const id = await delivery(request, baseURL ?? "", title, true);
    await slowCount(page, 800);
    await openDeliveries(page);
    await chooseByKeyboard(page, "Entrega", title, "Excluir");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(1500);
    await expect(confirmBox(page)).toHaveCount(0);
    await expect(del(page, title)).toBeFocused();
    await page.keyboard.press("Tab"); // o Tab volta a andar na página
    await expect(del(page, title)).not.toBeFocused();
    expect(await exists(request, id)).toBe(true);
    // E dá para abrir de novo.
    await chooseByKeyboard(page, "Entrega", title, "Excluir");
    await expect(confirmBox(page)).toContainText(SENTENCE);
  });

  test("Contagem que falha: abre sem a frase, o Tab guardado vale, e apagar funciona", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Contagem falha");
    const id = await delivery(request, baseURL ?? "", title, true);
    await slowCount(page, 500, true);
    await openDeliveries(page);
    await chooseByKeyboard(page, "Entrega", title, "Excluir");
    await page.keyboard.press("Tab");
    const apagar = confirmBox(page).getByRole("button", { name: "Apagar", exact: true });
    await expect(apagar).toBeFocused();
    await expect(confirmBox(page)).not.toContainText("ligada a");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Entrega apagada.")).toBeVisible();
    expect(await exists(request, id)).toBe(false);
  });

  test("Duas aberturas seguidas: só a segunda Entrega aparece na confirmação; Cancelar volta o foco a ela", async ({
    page,
    request,
    baseURL,
  }) => {
    const a = unique("Primeira aberta");
    const b = unique("Segunda aberta");
    await delivery(request, baseURL ?? "", a, true);
    await delivery(request, baseURL ?? "", b);
    await slowCount(page, 800);
    await openDeliveries(page);
    await choose(page, "Entrega", a, "Excluir");
    await choose(page, "Entrega", b, "Excluir");
    await expect(confirmBox(page)).toContainText(b);
    await page.waitForTimeout(1200);
    await expect(confirmBox(page)).toHaveCount(1);
    await expect(confirmBox(page)).not.toContainText(a);
    await confirmBox(page).getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(del(page, b)).toBeFocused();
  });

  test("Clique fora durante a espera: nada é apagado; se a confirmação abrir, Cancelar devolve o foco ao botão", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Clique fora");
    const id = await delivery(request, baseURL ?? "", title, true);
    await slowCount(page, 800);
    await openDeliveries(page);
    await choose(page, "Entrega", title, "Excluir");
    await page.getByRole("heading", { level: 1 }).click();
    await page.waitForTimeout(1200);
    expect(await exists(request, id)).toBe(true);
    if ((await confirmBox(page).count()) > 0) {
      await confirmBox(page).getByRole("button", { name: "Cancelar", exact: true }).click();
      await expect(del(page, title)).toBeFocused();
    }
    await page.keyboard.press("Tab"); // o teclado não ficou preso depois
    expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
  });

  // D-02 (baixa, aberto): hoje a confirmação abre por cima de Resultados. test.fail marca o defeito conhecido:
  // este teste passa a "falhar" (avisando) quando o defeito for corrigido; aí troque test.fail por test.
  test.fail(
    "D-02 · Trocar de tela durante a espera: a confirmação de apagar Entrega não aparece na outra tela",
    async ({ page, request, baseURL }) => {
      const title = unique("Troca de tela");
      const id = await delivery(request, baseURL ?? "", title, true);
      await slowCount(page, 1000);
      await openDeliveries(page);
      await choose(page, "Entrega", title, "Excluir");
      await page.getByRole("link", { name: "Resultados", exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Resultados", exact: true })).toBeVisible();
      await page.waitForTimeout(1500);
      await expect(confirmBox(page)).toHaveCount(0);
      expect(await exists(request, id)).toBe(true);
    },
  );
});
