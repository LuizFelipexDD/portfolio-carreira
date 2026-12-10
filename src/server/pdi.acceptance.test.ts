// Ticket 102 · Testes de aceitação na costura HTTP (Vitest + app.inject do Fastify).
// Só usa as rotas públicas /api/pdi*. Contrato em docs/specs/tests/102.md.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { flatBlock, withGoal } from "../testing/pdi-compat.ts";
import { buildApp } from "./app.ts";

const PORT = 3211;
const HOST = `localhost:${PORT}`;
const ORIGIN = `http://localhost:${PORT}`;
const TZ = "America/Sao_Paulo";

type App = Awaited<ReturnType<typeof buildApp>>;
type Method = "GET" | "POST" | "PUT" | "DELETE";

let dataDir: string;
let app: App;

const start = () => buildApp({ dataDir, port: PORT, timeZone: TZ, backupDir: join(dataDir, "..", "backups") });

beforeEach(async () => {
  dataDir = join(mkdtempSync(join(tmpdir(), "portfolio-102-http-")), "data");
  app = await start();
});

afterEach(async () => {
  await app.close();
  rmSync(join(dataDir, ".."), { recursive: true, force: true });
});

async function call(method: Method, url: string, payload?: unknown, headers: Record<string, string> = {}) {
  const write = method !== "GET";
  // 302: a Ação nasce num Objetivo; o term do 102 vira o goalId de um Objetivo daquele prazo.
  if (method === "POST" && url === "/api/pdi/actions" && payload)
    payload = await withGoal((o) => app.inject(o), { host: HOST, origin: ORIGIN }, payload as Record<string, unknown>);
  return app.inject({
    method,
    url,
    headers: { host: HOST, ...(write ? { origin: ORIGIN } : {}), ...headers },
    ...(write ? { payload: (payload ?? {}) as Record<string, unknown> } : {}),
  });
}

const dayIn = (offsetDays: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() + offsetDays * 86_400_000));

async function pdi() {
  const res = await call("GET", "/api/pdi");
  expect(res.statusCode).toBe(200);
  // 302: o bloco traz goals; flatBlock devolve a visão do 102 (goal e actions).
  const body = res.json() as { blocks: Parameters<typeof flatBlock>[0][] };
  return { blocks: body.blocks.map(flatBlock) } as unknown as {
    blocks: { term: string; goal: string | null; progress: number | null; actions: Record<string, unknown>[] }[];
  };
}

async function blockOf(term: string) {
  return (await pdi()).blocks.find((b) => b.term === term);
}

async function createAction(body: Record<string, unknown>) {
  const res = await call("POST", "/api/pdi/actions", body);
  expect(res.statusCode).toBe(201);
  return res.json() as { id: number };
}

describe("102 · HTTP", () => {
  it("Critério 1 · GET /api/pdi num PDI vazio devolve os 3 blocos sem objetivo, sem Ações e sem progresso", async () => {
    expect(await pdi()).toEqual({
      blocks: ["short", "medium", "long"].map((term) => ({ term, goal: null, progress: null, actions: [] })),
    });
  });

  // 302: a rota PUT /api/pdi/goals/:term saiu; o Objetivo nasce com POST /api/pdi/goals.
  it("Critério 2 · POST /api/pdi/goals salva o objetivo, que continua lá depois de reiniciar o servidor", async () => {
    const res = await call("POST", "/api/pdi/goals", { term: "medium", text: "Chegar a Sênior" });
    expect(res.statusCode).toBe(201);

    await app.close();
    app = await start();

    expect(await blockOf("medium")).toMatchObject({ goal: "Chegar a Sênior" });
  });

  it("POST /api/pdi/goals com um bloco que não existe não grava nada", async () => {
    const res = await call("POST", "/api/pdi/goals", { term: "xl", text: "Nada" }); // 302: rota nova

    expect([400, 404]).toContain(res.statusCode);
    expect((await pdi()).blocks.map((b) => b.goal)).toEqual([null, null, null]);
  });

  it("Critério 3 · POST /api/pdi/actions devolve 201 com a Ação A fazer, e ela aparece no bloco", async () => {
    const res = await call("POST", "/api/pdi/actions", {
      term: "short",
      title: "Curso de oratória",
      dueDate: dayIn(30),
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ id: expect.anything(), title: "Curso de oratória", status: "todo" });
    expect((await blockOf("short"))?.actions).toEqual([expect.objectContaining({ title: "Curso de oratória" })]);
  });

  it.each([
    ["sem título", { term: "short", title: " ", dueDate: "2027-01-15" }, { title: "Escreva um título para a Ação." }],
    ["sem prazo", { term: "short", title: "Ler um livro" }, { dueDate: "Escolha o prazo." }],
  ])("Critério 4 · POST %s devolve 400 com o aviso do campo e nada é gravado", async (_caso, body, fields) => {
    const res = await call("POST", "/api/pdi/actions", body);

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ fields });
    expect((await pdi()).blocks.flatMap((b) => b.actions)).toEqual([]);
  });

  it("Critério 5 · PUT com status done muda o progresso do bloco para feitas ÷ total", async () => {
    const a = await createAction({ term: "long", title: "Certificação", dueDate: dayIn(400) });
    await createAction({ term: "long", title: "Projeto open source", dueDate: dayIn(500) });

    const res = await call("PUT", `/api/pdi/actions/${a.id}`, { status: "done" });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: a.id, status: "done" });
    expect((await blockOf("long"))?.progress).toBe(0.5);
  });

  it("Critério 6 · PUT edita e DELETE tira a Ação do bloco; numa Ação que não existe, 404", async () => {
    const a = await createAction({ term: "medium", title: "Título antigo", dueDate: dayIn(60) });

    const edited = await call("PUT", `/api/pdi/actions/${a.id}`, { title: "Título novo" });
    expect(edited.statusCode).toBe(200);
    expect((await blockOf("medium"))?.actions).toEqual([expect.objectContaining({ id: a.id, title: "Título novo" })]);

    const removed = await call("DELETE", `/api/pdi/actions/${a.id}`);
    expect(removed.statusCode).toBeGreaterThanOrEqual(200);
    expect(removed.statusCode).toBeLessThan(300);
    expect((await blockOf("medium"))?.actions).toEqual([]);
    expect((await blockOf("medium"))?.progress).toBeNull();

    expect((await call("PUT", `/api/pdi/actions/${a.id}`, { title: "Volta?" })).statusCode).toBe(404);
    expect((await call("DELETE", "/api/pdi/actions/9999")).statusCode).toBe(404);
  });

  it("Critério 7 · Atrasada usa o dia de hoje no fuso do usuário: ontem é atrasada, hoje não", async () => {
    const yesterday = await createAction({ term: "short", title: "Venceu ontem", dueDate: dayIn(-1) });
    const today = await createAction({ term: "short", title: "Vence hoje", dueDate: dayIn(0) });

    const overdue = Object.fromEntries(((await blockOf("short"))?.actions ?? []).map((a) => [a.id, a.overdue]));

    expect(overdue).toEqual({ [yesterday.id]: true, [today.id]: false });
  });

  it("ADR 0005 · escrita sem Origin é recusada com 403 e nada é gravado", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/pdi/actions",
      headers: { host: HOST },
      payload: { term: "short", title: "Sem origem", dueDate: "2027-01-15" },
    });

    expect(res.statusCode).toBe(403);
    expect((await pdi()).blocks.flatMap((b) => b.actions)).toEqual([]);
  });
});
