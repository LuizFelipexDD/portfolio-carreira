// 707 · Card de Feedback: a linha da conversa ("1:1 com Tschumi") fica numa linha própria, logo abaixo do título,
// alinhada à esquerda com ele, e nada mais divide a linha do título ou a dela. Lista e Painel, em tela larga e a 360 px.
import { type APIRequestContext, expect, type Locator, type Page, test } from "@playwright/test";
import { orderProblems, textSpots } from "./feedback-order.ts";

const SHOTS = ".tmp/fullstack-707";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const DATE = /\d{2}\/\d{2}/;
type Box = { x: number; y: number; width: number; height: number };

async function seed(request: APIRequestContext, baseURL: string, data: Record<string, unknown>) {
  const res = await request.post("/api/feedbacks", { data: { date: today, ...data }, headers: { origin: baseURL } });
  expect(res.status(), await res.text()).toBe(201);
}

/** Caixas do texto do card. O botão "⋯" de opções fica no canto de todo card, fora do conteúdo, e não conta. */
async function visibleBoxes(item: Locator): Promise<{ text: string; box: Box }[]> {
  return item.evaluate((root) => {
    const out: { text: string; box: Box }[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
      if (text === "" || node.parentElement?.closest("button")) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      out.push({ text, box: { x: r.x, y: r.y, width: r.width, height: r.height } });
    }
    return out;
  });
}

const overlapsVertically = (a: Box, b: Box) => a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;

/** Problemas do critério 1 e 2: subtítulo abaixo do título, alinhado à esquerda, e ninguém na mesma linha dos dois. */
async function subtitleProblems(item: Locator, title: string, subtitle: string): Promise<string[]> {
  const boxes = await visibleBoxes(item);
  const t = boxes.find((b) => b.text === title);
  const s = boxes.find((b) => b.text === subtitle);
  if (!t || !s) return [`não achei título ou subtítulo em: ${boxes.map((b) => b.text).join(" | ")}`];
  const problems: string[] = [];
  if (s.box.y < t.box.y + t.box.height - 1) problems.push("subtítulo não está abaixo do título");
  if (Math.abs(s.box.x - t.box.x) > 2) problems.push(`subtítulo desalinhado: x ${s.box.x} contra ${t.box.x}`);
  for (const other of boxes) {
    if (other === t || other === s) continue;
    if (overlapsVertically(other.box, t.box)) problems.push(`"${other.text}" na linha do título`);
    if (overlapsVertically(other.box, s.box)) problems.push(`"${other.text}" na linha do subtítulo`);
  }
  return problems;
}

for (const width of [1280, 360]) {
  test(`Critérios 1 a 5 · ${width} px: '1:1 com Tschumi' na linha de baixo do título, na lista e no Painel`, async ({
    page,
    request,
    baseURL,
  }) => {
    const said = unique("Subtítulo 707");
    const title = unique("Retro 707");
    const skill = unique("Escuta");
    await seed(request, baseURL as string, {
      said,
      title,
      giver: "Tschumi",
      context: "one_on_one",
      type: "improvement",
      competencies: [skill],
      date: "3003-01-01", // no topo dos 5 recentes do Painel, depois das datas 2999-3002 de outros testes
    });
    await page.setViewportSize({ width, height: 900 });

    await page.goto("/#feedbacks");
    const item = page.getByRole("listitem").filter({ hasText: said });
    await expect(item).toBeVisible();
    expect(await subtitleProblems(item, title, "1:1 com Tschumi")).toEqual([]);
    expect(
      orderProblems(await textSpots(item), ["Ponto de melhoria", title, "1:1 com Tschumi", DATE, said, skill]),
    ).toEqual([]);
    await item.screenshot({ path: `${SHOTS}/lista-${width}.png` });

    await page.goto("/#painel");
    const recent = panelItem(page, said);
    await expect(recent).toBeVisible();
    expect(await subtitleProblems(recent, title, "1:1 com Tschumi")).toEqual([]);
    expect(orderProblems(await textSpots(recent), ["Ponto de melhoria", title, "1:1 com Tschumi", DATE, said])).toEqual(
      [],
    );
    await recent.screenshot({ path: `${SHOTS}/painel-${width}.png` });
  });
}

const panelItem = (page: Page, said: string) =>
  page.getByRole("list", { name: "Feedbacks recentes" }).getByRole("listitem").filter({ hasText: said });
