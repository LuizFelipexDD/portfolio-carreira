// 802 · Validação do Tester (docs/specs/tests/802.md, "Testes de tela"). Tela "Preparar 1:1", grupos Cursos concluídos
// e Ações feitas: o que entra no período, quem fica de fora por não ter data, Lixeira, grupo vazio, aviso ao leitor de
// tela, teclado, só leitura, 360 px e temas. Capturas em .tmp/tester-802/.
// O banco do teste é compartilhado: nomes únicos e anos só deste arquivo (1995 a 1997). A API não deixa escolher o dia
// em que a Ação ficou Feita (regra 4): o dia de outra data e a Ação feita antes da 0012 (sem data) são gravados direto
// no banco do teste, que fica em .tmp/ (como no 601 e no 702), nunca no banco real.
import { existsSync, readdirSync } from "node:fs";
import { join, sep } from "node:path";
import { type APIRequestContext, expect, type Locator, type Page, test } from "@playwright/test";
import Database from "better-sqlite3";

const SHOTS = ".tmp/tester-802";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const unique = (l: string) => `${l} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const dayMonth = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" });
const dayMonthYear = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
/** "De 1 de maio a 31 de maio de 1997" (docs/design/M8.md §2). */
const range = (from: string, to: string) =>
  `De ${(from.slice(0, 4) === to.slice(0, 4) ? dayMonth : dayMonthYear).format(utc(from))} a ${dayMonthYear.format(utc(to))}`;
const TERM = { short: "Curto prazo", medium: "Médio prazo", long: "Longo prazo" } as const;
type Term = keyof typeof TERM;

async function send(
  request: APIRequestContext,
  base: string,
  method: "post" | "put" | "delete",
  path: string,
  data = {},
) {
  const res = await request[method](path, { data, headers: { origin: base } });
  const text = await res.text();
  expect(res.ok(), `${method.toUpperCase()} ${path}: ${text}`).toBe(true);
  return (text ? JSON.parse(text) : {}) as { id: number };
}
const course = (request: APIRequestContext, base: string, data: Record<string, string>) =>
  send(request, base, "post", "/api/courses", { status: "completed", ...data });
async function goal(request: APIRequestContext, base: string, term: Term, label: string) {
  const text = unique(label);
  return { id: (await send(request, base, "post", "/api/pdi/goals", { term, text })).id, text };
}
/** Ação nova (A fazer); com status, passa pelo PUT, o mesmo caminho da tela do PDI. */
async function action(request: APIRequestContext, base: string, goalId: number, label: string, status?: string) {
  const title = unique(label);
  const { id } = await send(request, base, "post", "/api/pdi/actions", { goalId, title, dueDate: "2099-01-31" });
  if (status) await send(request, base, "put", `/api/pdi/actions/${id}`, { status });
  return { id, title };
}

/** Simula o passado no banco do teste: a Ação Feita guardou outro dia, ou foi feita antes da 0012 (null). */
function setDoneOn(actionId: number, doneOn: string | null) {
  const dir = process.env.E2E_DATA_DIR ?? "";
  expect(dir, "E2E_DATA_DIR do playwright.config.ts, dentro de .tmp/").toContain(`${sep}.tmp${sep}`);
  const db = new Database(join(dir, "portfolio.db"));
  try {
    const { changes } = db
      .prepare("UPDATE pdi_action SET done_on = ? WHERE id = ? AND status = 'done'")
      .run(doneOn, actionId);
    expect(changes, `Ação ${actionId} Feita`).toBe(1);
  } finally {
    db.close();
  }
}

/** Quantos Cursos concluídos sem data há fora da Lixeira, contados pela lista de Cursos (não pelo "Preparar"). */
async function coursesWithoutDate(request: APIRequestContext) {
  const list = (await (await request.get("/api/courses")).json()) as { status: string; completedOn: string | null }[];
  return list.filter((c) => c.status === "completed" && c.completedOn === null).length;
}
/** Quantas Ações Feitas sem data há fora da Lixeira, contadas pela leitura do PDI (não pelo "Preparar"). */
async function actionsWithoutDate(request: APIRequestContext) {
  type Pdi = { blocks: { goals: { actions: { status: string; doneOn: string | null }[] }[] }[] };
  const pdi = (await (await request.get("/api/pdi")).json()) as Pdi;
  return pdi.blocks
    .flatMap((b) => b.goals.flatMap((g) => g.actions))
    .filter((a) => a.status === "done" && a.doneOn === null).length;
}
const coursesOut = (n: number) =>
  n === 1 ? "1 Curso concluído sem data ficou de fora." : `${n} Cursos concluídos sem data ficaram de fora.`;
const actionsOut = (n: number) =>
  n === 1 ? "1 Ação feita sem data ficou de fora." : `${n} Ações feitas sem data ficaram de fora.`;

const group = (page: Page, name: string) =>
  page
    .locator("section.prep-group")
    .filter({ has: page.getByRole("heading", { name: new RegExp(`^${name} · \\d+$`) }) });
const titles = (g: Locator) => g.locator(".prep-list > li .prep-title");
const lines = (g: Locator) => g.locator(".prep-list > li .prep-line");
const period = (page: Page, name: string) =>
  page.getByRole("group", { name: "Período" }).getByRole("button", { name, exact: true });
const announced = (page: Page) => page.locator('section.prep [role="status"]');

/** "Datas" com De e Até; espera a frase do período novo (a lista muda junto). */
async function pickDates(page: Page, from: string, to: string) {
  const dates = period(page, "Datas");
  if ((await dates.getAttribute("aria-pressed")) !== "true") await dates.click();
  await page.getByLabel("De", { exact: true }).fill(from);
  await page.getByLabel("Até", { exact: true }).fill(to);
  await expect(page.locator(".prep-phrase")).toHaveText(`${range(from, to)}, as datas que você escolheu.`);
}

/** Textos abaixo de 4,5:1 (3:1 se grandes) dentro do elemento: a mesma conta do teste do tema (503). */
const lowContrast = (root: Locator) =>
  root.evaluate((el) => {
    const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) =>
      [r, g, b]
        .map((v) => (v ?? 0) / 255)
        .map((s) => (s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4))
        .reduce((a, v, i) => a + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
    const bgOf = (start: Element | null): number[] => {
      for (let n = start; n; n = n.parentElement) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c.length >= 3 && (c[3] ?? 1) > 0.9) return c;
      }
      return parse(getComputedStyle(document.body).backgroundColor);
    };
    const out: string[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const p = t.parentElement;
      if (!p || !t.textContent?.trim()) continue;
      const cs = getComputedStyle(p);
      const [a, b] = [lum(parse(cs.color)), lum(bgOf(p))].sort((x, y) => y - x);
      const ratio = ((a ?? 0) + 0.05) / ((b ?? 0) + 0.05);
      const size = Number.parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) out.push(`"${t.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}`);
    }
    return out;
  });

test.describe("802 · Preparar 1:1: Cursos concluídos e Ações feitas", () => {
  // Critério 4 em todos os testes: a tela só faz GET.
  let writes: string[] = [];
  test.beforeEach(({ page }) => {
    writes = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/") && r.method() !== "GET") writes.push(`${r.method()} ${r.url()}`);
    });
  });
  test.afterEach(() => {
    expect(writes, "a tela Preparar 1:1 não grava nada").toEqual([]);
  });

  test("Critério 1 · Curso concluído no período com nome, plataforma e data, do mais recente ao mais antigo; fora do período, em andamento, Lixeira e sem data ficam de fora; a linha conta os sem data em todo período e leva aos Cursos pelo teclado", async ({
    page,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    const first = unique("Curso do 1º dia");
    await course(request, base, { name: first, institution: "Alura", completedOn: "1997-05-01" });
    const last = unique("Curso do último dia");
    await course(request, base, { name: last, completedOn: "1997-05-31" });
    const outside = ["Curso antes", "Curso depois", "Curso em andamento", "Curso sem data", "Curso na Lixeira"].map(
      unique,
    );
    await course(request, base, { name: outside[0] as string, institution: "Udemy", completedOn: "1997-04-30" });
    await course(request, base, { name: outside[1] as string, institution: "Udemy", completedOn: "1997-06-01" });
    await course(request, base, { name: outside[2] as string, status: "in_progress", completedOn: "1997-05-15" });
    await course(request, base, { name: outside[3] as string });
    const gone = await course(request, base, { name: outside[4] as string, completedOn: "1997-05-15" });
    await send(request, base, "delete", `/api/courses/${gone.id}`);
    const undated = await coursesWithoutDate(request);
    expect(undated).toBeGreaterThan(0);

    await page.goto("/#preparar");
    await pickDates(page, "1997-05-01", "1997-05-31");
    const courses = group(page, "Cursos concluídos");
    await expect(courses.getByRole("heading", { level: 2 })).toHaveText("Cursos concluídos · 2");
    await expect(titles(courses)).toHaveText([last, first]);
    // Sem plataforma, a linha é só a data.
    await expect(lines(courses)).toHaveText(["31/05/1997", "Alura · 01/05/1997"]);
    for (const name of outside) await expect(page.getByText(name)).toHaveCount(0);
    await expect(courses.locator(".prep-out")).toHaveText(`${coursesOut(undated)} Abrir Cursos →`);
    await page.screenshot({ path: `${SHOTS}/cursos-1280.png`, fullPage: true });

    // Os sem data contam em qualquer período.
    await period(page, "Últimos 3 meses").click();
    await expect(page.locator(".prep-phrase")).toHaveText(/, os últimos 3 meses\.$/);
    await expect(courses.locator(".prep-out")).toHaveText(`${coursesOut(undated)} Abrir Cursos →`);

    // Teclado: nos grupos, só "Abrir Cursos →" recebe foco (itens não são links); Enter abre a tela Cursos.
    const stops = page
      .locator(".prep-groups")
      .locator("a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])");
    await expect(stops).toHaveText(["Abrir Cursos →"]);
    // 803 (docs/design/M8.md §5): do seletor, o Tab passa por "Copiar como texto" e depois entra nos grupos.
    await period(page, "Datas").focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Copiar como texto", exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Abrir Cursos →", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#cursos$/);
    await expect(page.getByRole("heading", { level: 1, name: "Cursos", exact: true })).toBeVisible();
  });

  test("Critério 2 · Ação feita no período com a Ação, o Objetivo, o bloco e 'feita em dd/mm/aaaa', da mais recente à mais antiga; não feita, fora do período, Lixeira e sem data ficam de fora; a linha conta as sem data", async ({
    page,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    const g = {
      short: await goal(request, base, "short", "Objetivo curto"),
      medium: await goal(request, base, "medium", "Objetivo médio"),
      long: await goal(request, base, "long", "Objetivo longo"),
    };
    const doneOn = async (term: Term, label: string, day: string | null) => {
      const a = await action(request, base, g[term].id, label, "done");
      setDoneOn(a.id, day);
      return a;
    };
    const shortOne = await doneOn("short", "Ação curta", "1997-05-01");
    const mediumOne = await doneOn("medium", "Ação média", "1997-05-31");
    const longOne = await doneOn("long", "Ação longa", "1997-05-15");
    const outside = [
      await action(request, base, g.long.id, "Ação a fazer"),
      await action(request, base, g.long.id, "Ação em andamento", "doing"),
      await doneOn("short", "Ação feita antes", "1997-04-30"),
      await doneOn("short", "Ação feita depois", "1997-06-01"),
      await doneOn("medium", "Ação feita sem data", null),
      await doneOn("medium", "Ação na Lixeira", "1997-05-20"),
    ];
    await send(request, base, "delete", `/api/pdi/actions/${outside[5]?.id}`);
    const trashedGoal = await goal(request, base, "short", "Objetivo na Lixeira");
    const inTrashedGoal = await action(request, base, trashedGoal.id, "Ação do Objetivo na Lixeira", "done");
    setDoneOn(inTrashedGoal.id, "1997-05-20");
    await send(request, base, "delete", `/api/pdi/goals/${trashedGoal.id}`);
    outside.push(inTrashedGoal);
    const undated = await actionsWithoutDate(request);
    expect(undated).toBeGreaterThan(0);

    await page.goto("/#preparar");
    await pickDates(page, "1997-05-01", "1997-05-31");
    const actions = group(page, "Ações feitas");
    await expect(actions.getByRole("heading", { level: 2 })).toHaveText("Ações feitas · 3");
    await expect(titles(actions)).toHaveText([mediumOne.title, longOne.title, shortOne.title]);
    await expect(lines(actions)).toHaveText([
      `Objetivo: ${g.medium.text} · Médio prazo · feita em 31/05/1997`,
      `Objetivo: ${g.long.text} · Longo prazo · feita em 15/05/1997`,
      `Objetivo: ${g.short.text} · Curto prazo · feita em 01/05/1997`,
    ]);
    for (const a of outside) await expect(page.getByText(a.title)).toHaveCount(0);
    await expect(actions.locator(".prep-out")).toHaveText(actionsOut(undated));
    // Sem link: o PDI não mostra a data (decisão do FullStack na entrega do 802).
    await expect(actions.getByRole("link")).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/acoes-1280.png`, fullPage: true });
  });

  test("Regras 2, 3 e 4 vistas na tela: editar a Ação feita sem data ou mandar 'Feita' de novo não inventa data; a data mandada pela API é ignorada; Lixeira e restaurar guardam o dia; desmarcar tira do período e marcar de novo vale hoje", async ({
    page,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    const mine = await goal(request, base, "medium", "Objetivo de julho");
    const other = await goal(request, base, "short", "Objetivo apagado e restaurado");
    const undatedOne = await action(request, base, mine.id, "Feita antes da atualização", "done");
    setDoneOn(undatedOne.id, null);
    const kept = await action(request, base, mine.id, "Feita em julho", "done");
    setDoneOn(kept.id, "1997-07-20");
    const trashed = await action(request, base, mine.id, "Feita e apagada", "done");
    setDoneOn(trashed.id, "1997-07-20");
    await send(request, base, "delete", `/api/pdi/actions/${trashed.id}`);
    const withGoal = await action(request, base, other.id, "Feita com o Objetivo apagado", "done");
    setDoneOn(withGoal.id, "1997-07-20");
    await send(request, base, "delete", `/api/pdi/goals/${other.id}`);
    const undated = await actionsWithoutDate(request);

    await page.goto("/#preparar");
    await pickDates(page, "1997-07-01", "1997-07-31");
    const actions = group(page, "Ações feitas");
    await expect(titles(actions)).toHaveText([kept.title]);
    await expect(actions.locator(".prep-out")).toHaveText(actionsOut(undated));

    // Regras 2 e 3: continuar Feita (outro título, Feita de novo) deixa a data como está, mesmo vazia.
    const edited = `${undatedOne.title} editada`;
    await send(request, base, "put", `/api/pdi/actions/${undatedOne.id}`, { title: edited });
    await send(request, base, "put", `/api/pdi/actions/${undatedOne.id}`, { status: "done" });
    // Regra 4: ninguém escolhe a data pela API.
    await send(request, base, "put", `/api/pdi/actions/${undatedOne.id}`, { doneOn: "1997-07-25" });
    await send(request, base, "put", `/api/pdi/actions/${kept.id}`, { doneOn: "1997-07-02", status: "done" });
    // Restaurar da Lixeira (a Ação, e o Objetivo com a sua Ação) devolve o mesmo dia.
    await send(request, base, "post", `/api/trash/pdi_action/${trashed.id}/restore`);
    await send(request, base, "post", `/api/trash/pdi_goal/${other.id}/restore`);

    await page.reload();
    await pickDates(page, "1997-07-01", "1997-07-31");
    await expect(titles(actions)).toHaveText([withGoal.title, trashed.title, kept.title]);
    await expect(lines(actions)).toHaveText([
      `Objetivo: ${other.text} · Curto prazo · feita em 20/07/1997`,
      `Objetivo: ${mine.text} · Médio prazo · feita em 20/07/1997`,
      `Objetivo: ${mine.text} · Médio prazo · feita em 20/07/1997`,
    ]);
    await expect(actions.locator(".prep-out")).toHaveText(actionsOut(undated));
    await expect(page.getByText(edited)).toHaveCount(0);

    // Desmarcar tira do período (e não vira "sem data"); marcar de novo vale o dia de hoje.
    await send(request, base, "put", `/api/pdi/actions/${kept.id}`, { status: "todo" });
    await page.reload();
    await pickDates(page, "1997-07-01", "1997-07-31");
    await expect(titles(actions)).toHaveText([withGoal.title, trashed.title]);
    await expect(actions.locator(".prep-out")).toHaveText(actionsOut(undated));
    await send(request, base, "put", `/api/pdi/actions/${kept.id}`, { status: "done" });
    await pickDates(page, today, today);
    const again = actions.locator(".prep-list > li").filter({ hasText: kept.title });
    await expect(again.locator(".prep-line")).toHaveText(
      `Objetivo: ${mine.text} · Médio prazo · feita em ${br(today)}`,
    );
    await expect(page.getByText(edited)).toHaveCount(0);
  });

  test("Critério 3 · cada grupo mostra quantos itens tem; grupo vazio não some, diz isso em uma frase e mantém a linha dos sem data; o aviso ao leitor de tela traz as 5 contas, também ao trocar o período pelo teclado", async ({
    page,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    await course(request, base, { name: unique("Curso de junho"), institution: "Coursera", completedOn: "1995-06-10" });
    await course(request, base, { name: unique("Curso sem data") });
    const mine = await goal(request, base, "long", "Objetivo de junho");
    setDoneOn((await action(request, base, mine.id, "Ação de junho", "done")).id, "1995-06-10");
    setDoneOn((await action(request, base, mine.id, "Ação sem data", "done")).id, null);
    const [undatedCourses, undatedActions] = [await coursesWithoutDate(request), await actionsWithoutDate(request)];

    await page.goto("/#preparar");
    await pickDates(page, "1995-06-10", "1995-06-10");
    await expect(announced(page)).toHaveText(
      "De 10 de junho a 10 de junho de 1995: 0 Entregas, 0 Elogios, 0 Pontos de melhoria, 1 Curso concluído, 1 Ação feita.",
    );
    for (const name of ["Cursos concluídos", "Ações feitas"]) {
      await expect(group(page, name).getByRole("heading", { level: 2 })).toHaveText(`${name} · 1`);
      await expect(group(page, name).locator(".prep-list > li")).toHaveCount(1);
    }
    await expect(page.getByText("Nada registrado neste período. Tente um período maior.")).toHaveCount(0);

    // Tudo vazio: os 5 grupos continuam, com "· 0" e a frase de cada um.
    await pickDates(page, "1996-01-01", "1996-01-02");
    await expect(page.locator("section.prep-group h2")).toHaveText([
      "Entregas · 0",
      "Elogios · 0",
      "Pontos de melhoria · 0",
      "Cursos concluídos · 0",
      "Ações feitas · 0",
    ]);
    const courses = group(page, "Cursos concluídos");
    const actions = group(page, "Ações feitas");
    await expect(courses.locator(".none")).toHaveText("Nenhum Curso concluído neste período.");
    await expect(actions.locator(".none")).toHaveText("Nenhuma Ação do PDI feita neste período.");
    await expect(courses.locator(".prep-list")).toHaveCount(0);
    await expect(actions.locator(".prep-list")).toHaveCount(0);
    await expect(page.getByText("Nada registrado neste período. Tente um período maior.")).toBeVisible();
    // O grupo vazio ainda diz quantos ficaram de fora por não ter data.
    await expect(courses.locator(".prep-out")).toHaveText(`${coursesOut(undatedCourses)} Abrir Cursos →`);
    await expect(actions.locator(".prep-out")).toHaveText(actionsOut(undatedActions));
    await expect(announced(page)).toHaveText(
      "De 1 de janeiro a 2 de janeiro de 1996: 0 Entregas, 0 Elogios, 0 Pontos de melhoria, 0 Cursos concluídos, 0 Ações feitas.",
    );
    await page.screenshot({ path: `${SHOTS}/vazio-1280.png`, fullPage: true });

    // Pelo teclado, nas pílulas: o aviso traz as 5 contas, as mesmas dos títulos dos grupos.
    await period(page, "Últimos 3 meses").focus();
    await page.keyboard.press("Enter");
    await expect(period(page, "Últimos 3 meses")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".prep-phrase")).toHaveText(/, os últimos 3 meses\.$/);
    const counts = (await page.locator("section.prep-group h2").allInnerTexts()).map((h) => h.split("· ")[1]);
    await expect(announced(page)).toHaveText(
      /^De .+: \d+ Entregas?, \d+ Elogios?, \d+ Pontos? de melhoria, \d+ Cursos? concluídos?, \d+ (Ação feita|Ações feitas)\.$/,
    );
    expect(((await announced(page).textContent()) ?? "").split(": ")[1]?.match(/\d+/g)).toEqual(counts);
  });

  test("Critério 4 · a tela só lê: trocar o período, errar a data, abrir Cursos e voltar não gravam nada, não fazem cópia e os dados ficam iguais", async ({
    page,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    await course(request, base, { name: unique("Curso de hoje"), completedOn: today });
    await course(request, base, { name: unique("Curso sem data") });
    const mine = await goal(request, base, "short", "Objetivo de hoje");
    await action(request, base, mine.id, "Ação de hoje", "done");
    const paths = ["/api/deliveries", "/api/feedbacks", "/api/courses", "/api/appraisals", "/api/competencies"];
    const data = () =>
      Promise.all([...paths, "/api/pdi", "/api/trash"].map(async (p) => (await request.get(p)).text()));
    const copiesDir = join(process.env.E2E_DATA_DIR ?? "", "backups");
    const copies = () => (existsSync(copiesDir) ? readdirSync(copiesDir).sort() : []);
    const before = await data();
    const copiesBefore = copies();

    await page.goto("/#preparar");
    // force: a opção desativada (aria-disabled) também é apertada e não pode gravar nada.
    for (const name of ["Últimos 3 meses", "Uma Avaliação", "Datas", "Desde a última Avaliação"]) {
      await period(page, name).click({ force: true });
    }
    await pickDates(page, "1997-05-01", "1997-05-31");
    await page.getByLabel("Até", { exact: true }).fill("1997-04-01");
    await expect(page.getByRole("alert").filter({ hasText: "A data “Até” vem antes da data “De”." })).toBeVisible();
    await pickDates(page, today, today);
    await page.getByRole("link", { name: "Abrir Cursos →", exact: true }).click();
    await expect(page).toHaveURL(/#cursos$/);
    await page.getByRole("link", { name: "Preparar 1:1", exact: true }).click();
    await expect(page.locator(".prep-phrase")).toBeVisible();
    await page.reload();
    await expect(page.locator(".prep-phrase")).toBeVisible();

    expect(await data()).toEqual(before);
    expect(copies(), "nenhuma cópia nova na pasta de cópias do teste").toEqual(copiesBefore);
  });

  test("360 px sem rolagem lateral com nomes longos sem espaço nos dois grupos; temas escuro e claro com contraste de leitura nos grupos novos", async ({
    page,
    request,
    baseURL,
  }) => {
    const base = baseURL as string;
    const long = (word: string, n: number) => `${Date.now()}${word.repeat(Math.ceil(n / word.length)).slice(0, n)}`;
    await course(request, base, {
      name: long("CursoSemEspaco", 280),
      institution: long("PlataformaSemEspaco", 280),
      completedOn: "1995-08-10",
    });
    await course(request, base, { name: unique("Curso sem data") });
    const mine = await send(request, base, "post", "/api/pdi/goals", {
      term: "long",
      text: long("ObjetivoSemEspaco", 480),
    });
    const a = await send(request, base, "post", "/api/pdi/actions", {
      goalId: mine.id,
      title: long("AcaoSemEspaco", 180),
      dueDate: "2099-01-31",
    });
    await send(request, base, "put", `/api/pdi/actions/${a.id}`, { status: "done" });
    setDoneOn(a.id, "1995-08-10");

    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await page.goto("/#preparar");
    await pickDates(page, "1995-08-01", "1995-08-31");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const fresh = [group(page, "Cursos concluídos"), group(page, "Ações feitas")];
    for (const g of fresh) await expect(g.locator(".prep-list > li")).toHaveCount(1);
    for (const g of fresh) expect(await lowContrast(g), "tema escuro").toEqual([]);
    await page.screenshot({ path: `${SHOTS}/escuro-1280.png`, fullPage: true });

    await page.evaluate(() => {
      localStorage.setItem("theme", "light");
      (window as unknown as { __applyTheme: () => void }).__applyTheme();
    });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    for (const g of fresh) expect(await lowContrast(g), "tema claro").toEqual([]);

    await page.setViewportSize({ width: 360, height: 800 });
    const wide = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const inside = [...document.querySelectorAll("#h-prep-cur, #h-prep-acao")].flatMap((h) => [
        ...(h.closest("section")?.querySelectorAll("*") ?? []),
      ]);
      return {
        scroll: document.documentElement.scrollWidth - vw,
        beyond: inside.filter((e) => e.getBoundingClientRect().right > vw + 0.5).map((e) => e.className),
      };
    });
    expect(wide).toEqual({ scroll: 0, beyond: [] });
    await page.screenshot({ path: `${SHOTS}/claro-360.png`, fullPage: true });
  });
});
