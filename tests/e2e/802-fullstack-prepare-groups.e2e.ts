// 802 · Teste de tela básico do FullStack (o Tester escreve os do ticket na validação): na tela "Preparar 1:1",
// os grupos Cursos concluídos e Ações feitas aparecem depois dos Feedbacks, com contagem, itens e frase do vazio.
// O banco do teste é compartilhado: nomes únicos; o vazio usa 1998 (ninguém mais usa).
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const SHOTS = ".tmp/fullstack-802";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

async function send(request: APIRequestContext, baseURL: string, method: "post" | "put", path: string, data: object) {
  const res = await request[method](path, { data, headers: { origin: baseURL } });
  expect(res.ok(), await res.text()).toBe(true);
  return (await res.json()) as { id: number };
}

const group = (page: Page, name: string) =>
  page
    .locator("section.prep-group")
    .filter({ has: page.getByRole("heading", { name: new RegExp(`^${name} · \\d+$`) }) });

async function pickDates(page: Page, from: string, to: string) {
  await page.getByRole("group", { name: "Período" }).getByRole("button", { name: "Datas", exact: true }).click();
  await page.getByLabel("De", { exact: true }).fill(from);
  await page.getByLabel("Até", { exact: true }).fill(to);
}

test("802 · Cursos concluídos e Ações feitas no período, com contagem, e frases do vazio; a tela só lê", async ({
  page,
  request,
  baseURL,
}) => {
  const base = baseURL as string;
  const course = unique("Curso 802");
  await send(request, base, "post", "/api/courses", {
    name: course,
    institution: "Alura",
    status: "completed",
    completedOn: today,
  });
  // Concluído sem data: fica de fora e é contado na linha do grupo (em qualquer período).
  await send(request, base, "post", "/api/courses", { name: unique("Sem data 802"), status: "completed" });
  const goalText = unique("Objetivo 802");
  const goal = await send(request, base, "post", "/api/pdi/goals", { term: "medium", text: goalText });
  const actionTitle = unique("Ação 802");
  const action = await send(request, base, "post", "/api/pdi/actions", {
    goalId: goal.id,
    title: actionTitle,
    dueDate: "2099-01-31",
  });
  await send(request, base, "put", `/api/pdi/actions/${action.id}`, { status: "done" });

  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/") && r.method() !== "GET") writes.push(`${r.method()} ${r.url()}`);
  });
  await page.goto("/#preparar");
  await pickDates(page, today, today);
  await expect(page.locator(".prep-phrase")).toHaveText(/, as datas que você escolheu\.$/);

  // Ordem fixa dos 5 grupos (docs/design/M8.md §3).
  await expect(page.locator("section.prep-group h2")).toHaveText([
    /^Entregas · \d+$/,
    /^Elogios · \d+$/,
    /^Pontos de melhoria · \d+$/,
    /^Cursos concluídos · \d+$/,
    /^Ações feitas · \d+$/,
  ]);

  const courses = group(page, "Cursos concluídos");
  const c = courses.locator(".prep-list > li").filter({ hasText: course });
  await expect(c).toHaveCount(1);
  await expect(c.locator(".prep-line")).toHaveText(`Alura · ${ddmmyyyy(today)}`);

  const actions = group(page, "Ações feitas");
  const a = actions.locator(".prep-list > li").filter({ hasText: actionTitle });
  await expect(a).toHaveCount(1);
  await expect(a.locator(".prep-line")).toHaveText(`Objetivo: ${goalText} · Médio prazo · feita em ${ddmmyyyy(today)}`);

  await expect(courses.locator(".prep-out")).toHaveText(
    /^\d+ Cursos? concluídos? sem data (ficou|ficaram) de fora\. Abrir Cursos →$/,
  );
  await expect(courses.getByRole("link", { name: "Abrir Cursos →", exact: true })).toHaveAttribute("href", "#cursos");

  // A contagem do h2 vem do core e bate com os itens mostrados.
  for (const g of [courses, actions]) {
    const n = Number(((await g.getByRole("heading").textContent()) ?? "").split("·")[1]?.trim());
    await expect(g.locator(".prep-list > li")).toHaveCount(n);
  }
  await page.screenshot({ path: `${SHOTS}/groups-1280.png`, fullPage: true });

  // Grupos vazios: não somem, mostram "· 0" e a frase da spec.
  await pickDates(page, "1998-01-01", "1998-01-02");
  await expect(page.getByRole("heading", { name: "Cursos concluídos · 0", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ações feitas · 0", exact: true })).toBeVisible();
  await expect(page.getByText("Nenhum Curso concluído neste período.")).toBeVisible();
  await expect(page.getByText("Nenhuma Ação do PDI feita neste período.")).toBeVisible();

  // 360 px: grupos em 1 coluna, sem rolagem lateral.
  await page.setViewportSize({ width: 360, height: 800 });
  await pickDates(page, today, today);
  await expect(group(page, "Ações feitas").getByText(actionTitle)).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `${SHOTS}/groups-360.png`, fullPage: true });

  expect(writes).toEqual([]);
});
