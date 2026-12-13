// 702 · Retrabalho 1: restaurar um Resultado cuja Entrega também está na Lixeira avisa isso na tela.
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import Database from "better-sqlite3";

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

test("Lixeira · Resultado restaurado numa Entrega apagada: a tela diz a Entrega e que ela está na Lixeira", async ({
  page,
  request,
  baseURL,
}) => {
  const headers = { origin: baseURL as string };
  const title = unique("Entrega apagada");
  const description = unique("Resultado da apagada");
  const res = await request.post("/api/deliveries", { data: { date: today, title }, headers });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: number };
  const db = new Database(join(process.env.E2E_DATA_DIR as string, "portfolio.db"));
  try {
    const now = new Date().toISOString();
    const outcome = db
      .prepare("INSERT INTO outcome (date, description, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?)")
      .run(today, description, now, now, now).lastInsertRowid;
    db.prepare("INSERT INTO outcome_delivery (outcome_id, delivery_id) VALUES (?, ?)").run(outcome, id);
  } finally {
    db.close();
  }
  expect((await request.delete(`/api/deliveries/${id}`, { data: {}, headers })).status()).toBe(204);

  await page.goto("/#lixeira");
  const item = page
    .getByRole("list", { name: "Itens na Lixeira" })
    .getByRole("listitem")
    .filter({ hasText: description });
  await expect(item.locator(".tipo")).toHaveText("Resultado");
  await expect(item).toContainText("Apagado em");
  await item.getByRole("button", { name: `Restaurar ${description}`, exact: true }).click();
  await expect(page.getByText(`Resultado restaurado na Entrega "${title}" (ela está na Lixeira).`)).toBeVisible();
  const entrega = page.getByRole("list", { name: "Itens na Lixeira" }).getByRole("listitem").filter({ hasText: title });
  await expect(entrega).toBeVisible();
});
