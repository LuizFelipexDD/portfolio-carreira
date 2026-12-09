// Ticket 102 · Retrabalho 1: textos da tela PDI (plural da contagem e subtítulo que vale também no celular).
import { expect, test } from "@playwright/test";

const origin = (baseURL: string | undefined) => ({ origin: baseURL ?? "" });

test("um bloco com 1 Ação feita diz '1 de 1 ação feita' e o subtítulo não fala em esquerda e direita", async ({
  page,
  request,
  baseURL,
}) => {
  const res = await request.get("/api/pdi");
  const { blocks } = (await res.json()) as { blocks: { actions: { id: number }[] }[] };
  for (const a of blocks.flatMap((b) => b.actions)) {
    await request.delete(`/api/pdi/actions/${a.id}`, { data: {}, headers: origin(baseURL) });
  }
  const created = await request.post("/api/pdi/actions", {
    data: { term: "long", title: `Plural ${Date.now()}`, dueDate: "2030-01-15" },
    headers: origin(baseURL),
  });
  const { id } = (await created.json()) as { id: number };
  await request.put(`/api/pdi/actions/${id}`, { data: { status: "done" }, headers: origin(baseURL) });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#pdi");
  const long = page.getByRole("region", { name: "Longo prazo · mais de 18 meses" });
  await expect(long.getByText("1 de 1 ação feita (100%)")).toBeVisible();
  await expect(page.getByText("Do curto ao longo prazo, do mais próximo ao mais distante.")).toBeVisible();
  await expect(page.getByText(/esquerda/i)).toHaveCount(0);
});
