// Integração 101 + 102 (Fullstack): a Ação do PDI passa pela Lixeira, e o foco depois de restaurar
// não fica pendente quando a Lixeira falha ao recarregar (observação baixa do Tester no 101).
import { expect, test } from "@playwright/test";
import { actionChoose, actionToggle, postAction } from "./pdi-compat.ts";

const origin = (baseURL: string | undefined) => ({ origin: baseURL ?? "" });

test("apagar a Ação leva para a Lixeira com o bloco na etiqueta, e restaurar a devolve ao bloco", async ({
  page,
  request,
  baseURL,
}) => {
  const title = `Ação na Lixeira ${Date.now()}`;
  await postAction(request, baseURL ?? "", { term: "short", title, dueDate: "2030-02-01" }); // 302: via Objetivo

  await page.goto("/#pdi");
  await actionChoose(page, title, "Excluir"); // 401: Excluir no menu de 3 pontinhos
  const dialog = page.getByRole("alertdialog", { name: "Apagar a Ação do PDI?" });
  await expect(dialog).toContainText(`“${title}” vai para a Lixeira por 30 dias.`);
  await dialog.getByRole("button", { name: "Apagar" }).click();
  await expect(page.getByRole("status")).toHaveText("Ação apagada.");
  await expect(actionToggle(page, title)).toHaveCount(0);

  await page.goto("/#lixeira");
  const row = page.locator("li.entry").filter({ hasText: title });
  await expect(row.locator(".tipo")).toHaveText("Ação do PDI · Curto prazo");
  await row.getByRole("button", { name: `Restaurar ${title}` }).click();
  await expect(page.getByRole("status")).toHaveText("Ação restaurada.");
  await expect(row).toHaveCount(0);

  await page.goto("/#pdi");
  const short = page.getByRole("region", { name: "Curto prazo · até 6 meses" });
  await expect(short.getByText(title, { exact: true })).toBeVisible();
});

test("restaurou, mas a Lixeira falhou ao recarregar: o foco vai ao título e não pula depois", async ({
  page,
  request,
  baseURL,
}) => {
  const title = `Foco sem lista ${Date.now()}`;
  // Dois itens: depois de restaurar um, ainda sobra um "Restaurar" para onde o foco antigo pularia.
  for (const name of [`${title} (fica)`, title]) {
    const created = await request.post("/api/deliveries", {
      data: { date: "2026-12-01", title: name },
      headers: origin(baseURL),
    });
    const { id } = (await created.json()) as { id: number };
    await request.delete(`/api/deliveries/${id}`, { data: {}, headers: origin(baseURL) });
  }

  let failTrash = false;
  await page.route("**/api/trash", (route) =>
    failTrash
      ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "Falhou." }) })
      : route.continue(),
  );
  await page.goto("/#lixeira");
  const restore = page.getByRole("button", { name: `Restaurar ${title}`, exact: true });
  await expect(restore).toBeVisible();

  failTrash = true;
  await restore.click();
  await expect(page.getByRole("status")).toHaveText("Entrega restaurada.");
  const heading = page.getByRole("heading", { level: 1, name: "Lixeira" });
  await expect(heading).toBeFocused();

  // A próxima carga que dá certo (volta do foco à janela) não pode puxar o foco para outro lugar.
  failTrash = false;
  await page.evaluate(() => dispatchEvent(new Event("focus")));
  await expect(page.getByRole("button", { name: `Restaurar ${title} (fica)` })).toBeVisible();
  await expect(heading).toBeFocused();
});
