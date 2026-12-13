// Ticket 702 · Validação: métricas juntadas de 2 Resultados e Resultado antigo na Lixeira (tela).
import { join } from "node:path";
import { type APIRequestContext, expect, test } from "@playwright/test";
import Database from "better-sqlite3";
import { choose } from "./records-menu.ts";

const SHOTS = ".tmp/tester-702";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

async function seed(request: APIRequestContext, baseURL: string, data: Record<string, unknown>) {
  const res = await request.post("/api/deliveries", { data: { date: today, ...data }, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: number };
}

/** Um Resultado antigo na Lixeira, ligado à Entrega (a API de Resultados não existe mais: grava no banco do teste). */
function trashedOutcome(deliveryId: number, description: string) {
  const db = new Database(join(process.env.E2E_DATA_DIR as string, "portfolio.db"));
  try {
    const now = new Date().toISOString();
    const { lastInsertRowid } = db
      .prepare("INSERT INTO outcome (date, description, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?)")
      .run(today, description, now, now, now);
    db.prepare("INSERT INTO outcome_delivery (outcome_id, delivery_id) VALUES (?, ?)").run(lastInsertRowid, deliveryId);
  } finally {
    db.close();
  }
}

test.describe("702 · Validação", () => {
  test("Critério 4 · Dois números juntados continuam separados no formulário de edição, também ao mexer no campo", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Duas métricas");
    await seed(request, baseURL as string, { title, resultMetric: "-50%\n120 clientes" });
    await page.goto("/#entregas");
    await choose(page, "Entrega", title, "Editar");
    const metric = page.getByRole("dialog").getByLabel("Número ou métrica", { exact: true });
    await expect(metric).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/metricas-juntas.png` });
    await metric.press("Control+End");
    await metric.press("!");
    await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const list = (await (await request.get("/api/deliveries")).json()) as Array<Record<string, string>>;
    expect(list.find((d) => d.title === title)?.resultMetric).toMatch(/-50%[\s;,·|]+120 clientes!/);
  });

  test("Lixeira · O Resultado antigo aparece com nome em português e, ao restaurar, a tela diz para qual Entrega foi", async ({
    page,
    request,
    baseURL,
  }) => {
    const title = unique("Entrega que recebe");
    const description = unique("Resultado apagado");
    const { id } = await seed(request, baseURL as string, { title });
    trashedOutcome(id, description);
    await page.goto("/#lixeira");
    const item = page
      .getByRole("list", { name: "Itens na Lixeira" })
      .getByRole("listitem")
      .filter({ hasText: description });
    await expect(item).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/lixeira-resultado.png` });
    await expect.soft(item.locator(".tipo")).toContainText("Resultado");
    await expect.soft(item).toContainText("Apagado em");
    await item.getByRole("button", { name: `Restaurar ${description}`, exact: true }).click();
    await expect(page.getByText(new RegExp(`Resultado.*${title}`))).toBeVisible();
  });

  test("Teclado · Tab vai de 'Resultado' a 'Número ou métrica' e a 'Quer contar mais?', e Ctrl+Enter salva", async ({
    page,
    request,
  }) => {
    const title = unique("Entrega pelo teclado");
    await page.goto("/#entregas");
    await page.getByRole("button", { name: "Novo registro", exact: true }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByLabel("O que você entregou?").fill(title);
    await drawer.getByLabel("Resultado", { exact: true }).focus();
    await page.keyboard.type("Feito sem mouse");
    await page.keyboard.press("Tab");
    await expect(drawer.getByLabel("Número ou métrica", { exact: true })).toBeFocused();
    await page.keyboard.type("10");
    await page.keyboard.press("Tab");
    await expect(drawer.getByText("Quer contar mais?", { exact: true })).toBeFocused();
    await page.keyboard.press("Control+Enter");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const list = (await (await request.get("/api/deliveries")).json()) as Array<Record<string, string>>;
    expect(list.find((d) => d.title === title)).toMatchObject({ result: "Feito sem mouse", resultMetric: "10" });
  });
});
