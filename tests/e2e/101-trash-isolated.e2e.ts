// Ticket 101 · Sugestão 4 do Reviewer: se só a Lixeira falhar ao carregar, o Painel e as Entregas seguem sem erro.
import { expect, test } from "@playwright/test";

test("falha só na Lixeira não leva o Painel nem as Entregas junto", async ({ page }) => {
  await page.route("**/api/trash", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Falhou." }) }),
  );

  await page.goto("/#painel");
  const year = new Date().getFullYear();
  await expect(page.getByRole("group", { name: new RegExp(`Entregas registradas em ${year}`) })).toBeVisible();
  await expect(page.locator(".err-box")).toHaveCount(0);

  await page.goto("/#entregas");
  await expect(page.getByRole("heading", { level: 1, name: "Entregas" })).toBeVisible();
  await expect(page.locator(".err-box")).toHaveCount(0);

  await page.goto("/#lixeira");
  await expect(page.locator(".err-box")).toBeVisible();
});
