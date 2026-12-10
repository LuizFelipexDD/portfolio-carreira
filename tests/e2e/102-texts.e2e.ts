// Ticket 102 · Retrabalho 1: textos da tela PDI (plural da contagem e subtítulo que vale também no celular).
import { expect, test } from "@playwright/test";
import { allActions, postAction } from "./pdi-compat.ts";

const origin = (baseURL: string | undefined) => ({ origin: baseURL ?? "" });

test("um bloco com 1 Ação feita diz '1 de 1 ação feita' e o subtítulo não fala em esquerda e direita", async ({
  page,
  request,
  baseURL,
}) => {
  for (const a of await allActions(request)) {
    await request.delete(`/api/pdi/actions/${a.id}`, { data: {}, headers: origin(baseURL) });
  }
  const created = await postAction(request, baseURL ?? "", {
    term: "long",
    title: `Plural ${Date.now()}`,
    dueDate: "2030-01-15",
  }); // 302: via Objetivo
  const { id } = (await created.json()) as { id: number };
  await request.put(`/api/pdi/actions/${id}`, { data: { status: "done" }, headers: origin(baseURL) });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#pdi");
  const long = page.getByRole("region", { name: "Longo prazo · mais de 18 meses" });
  await expect(long.getByText("1 de 1 ação feita (100%)").first()) /* 302: o prazo e o Objetivo mostram a conta */
    .toBeVisible();
  // 302: subtítulo novo do protótipo do M3 (vale no celular e não fala em esquerda e direita).
  await expect(
    page.getByText("Cada prazo reúne os seus Objetivos; cada Ação fica debaixo do seu Objetivo."),
  ).toBeVisible();
  await expect(page.getByText(/esquerda/i)).toHaveCount(0);
});
