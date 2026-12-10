// Ticket 103 · PDI no Painel, na costura HTTP (app.inject): GET /api/dashboard traz as contas de cada bloco
// e o checklist "O que fazer", prontos do core. Banco numa pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { localToday } from "../core/pdi.ts";
import { flatBlock, withGoal } from "../testing/pdi-compat.ts";
import { buildApp } from "./app.ts";

const PORT = 3212;
const TZ = "America/Sao_Paulo";
const headers = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };

type App = Awaited<ReturnType<typeof buildApp>>;
type Action = { id: number; term: string; title: string; dueDate: string; status: string; overdue: boolean };
type Summary = {
  blocks: { term: string; progress: number | null; done?: number; total?: number }[];
  todo: Action[];
  pendingCount: number;
  actionCount: number;
};

let root: string;
let app: App;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-103-"));
  app = await buildApp({ dataDir: join(root, "data"), port: PORT, timeZone: TZ });
});

afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true });
});

/** AAAA-MM-DD a "days" dias de hoje, no fuso do servidor. */
function day(days: number): string {
  const base = new Date(`${localToday(TZ)}T00:00:00Z`);
  return new Date(base.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

async function create(term: string, title: string, dueDate: string, status?: string): Promise<Action> {
  const res = await app.inject({
    method: "POST",
    url: "/api/pdi/actions",
    headers,
    payload: JSON.stringify(await withGoal((o) => app.inject(o), headers, { term, title, dueDate })), // 302: via Objetivo
  });
  expect(res.statusCode).toBe(201);
  const action = res.json() as Action;
  if (status) await setStatus(action.id, status);
  return action;
}

async function setStatus(id: number, status: string) {
  const res = await app.inject({
    method: "PUT",
    url: `/api/pdi/actions/${id}`,
    headers,
    payload: JSON.stringify({ status }),
  });
  expect(res.statusCode).toBe(200);
}

async function summary(): Promise<Summary> {
  const res = await app.inject({ method: "GET", url: "/api/dashboard", headers: { host: headers.host } });
  expect(res.statusCode).toBe(200);
  return res.json().pdi;
}

const block = (s: Summary, term: string) => s.blocks.find((b) => b.term === term);

describe("103 · PDI no Painel (GET /api/dashboard)", () => {
  it("Critério 1 · Dadas 1 de 4 Ações do Curto feitas, o bloco curto vem com progresso 0,25 (1 de 4)", async () => {
    await create("short", "A", day(10), "done");
    await create("short", "B", day(11));
    await create("short", "C", day(12), "doing");
    await create("short", "D", day(13));
    await create("medium", "Outro bloco", day(200), "done");

    expect(block(await summary(), "short")).toEqual({ term: "short", progress: 0.25, done: 1, total: 4 });
  });

  it("Critério 2 · Cada bloco conta só as suas Ações; o bloco sem Ações vem com progresso null e sem done/total", async () => {
    await create("short", "Curta", day(5));
    await create("medium", "Média feita", day(200), "done");
    await create("medium", "Média", day(210));

    const s = await summary();
    expect(s.blocks.map((b) => b.term)).toEqual(["short", "medium", "long"]);
    expect(block(s, "short")).toEqual({ term: "short", progress: 0, done: 0, total: 1 });
    expect(block(s, "medium")).toEqual({ term: "medium", progress: 0.5, done: 1, total: 2 });
    expect(block(s, "long")).toEqual({ term: "long", progress: null });
  });

  it("Critério 3 · O checklist traz até 6 não feitas, do prazo mais próximo ao mais distante, com as atrasadas marcadas", async () => {
    await create("long", "Longe", day(600));
    await create("short", "Feita não entra", day(-30), "done");
    await create("medium", "Média", day(300));
    await create("short", "Atrasada", day(-2));
    await create("short", "Vence hoje", day(0), "doing");
    await create("long", "Mais longe", day(700));
    await create("short", "Amanhã", day(1));
    await create("medium", "Fora do limite", day(800));
    await create("short", "Bem atrasada", day(-40));

    const s = await summary();
    expect(s.todo.map((a) => a.title)).toEqual(["Bem atrasada", "Atrasada", "Vence hoje", "Amanhã", "Média", "Longe"]);
    expect(s.todo.filter((a) => a.overdue).map((a) => a.title)).toEqual(["Bem atrasada", "Atrasada"]);
    expect(s.todo.map((a) => a.term)).toEqual(["short", "short", "short", "short", "medium", "long"]);
    expect(s.todo[0]).toMatchObject({ dueDate: day(-40), status: "todo" });
    expect(s.pendingCount).toBe(8);
    expect(s.actionCount).toBe(9);
  });

  it("Critério 4 · Marcar uma Ação do checklist como Feita: ela sai da lista, a barra sobe e o PDI mostra Feita", async () => {
    const first = await create("short", "Primeira", day(3));
    await create("short", "Segunda", day(4));
    expect(block(await summary(), "short")).toMatchObject({ progress: 0, done: 0 });

    await setStatus(first.id, "done");

    const s = await summary();
    expect(s.todo.map((a) => a.title)).toEqual(["Segunda"]);
    expect(block(s, "short")).toEqual({ term: "short", progress: 0.5, done: 1, total: 2 });
    const pdi = (await app.inject({ method: "GET", url: "/api/pdi", headers: { host: headers.host } })).json();
    const short = flatBlock(pdi.blocks.find((b: { term: string }) => b.term === "short")); // 302: Ações nos Objetivos
    expect((short.actions as unknown as Action[]).find((a) => a.id === first.id)?.status).toBe("done");
  });

  it("Critério 5 · Sem nenhuma Ação, o checklist vem vazio com actionCount 0; tudo feito dá pendingCount 0", async () => {
    expect(await summary()).toEqual({
      blocks: [
        { term: "short", progress: null },
        { term: "medium", progress: null },
        { term: "long", progress: null },
      ],
      todo: [],
      pendingCount: 0,
      actionCount: 0,
    });

    await create("long", "Feita", day(400), "done");
    expect(await summary()).toMatchObject({ todo: [], pendingCount: 0, actionCount: 1 });
  });

  it("A Ação apagada sai do checklist e da conta, e o PDI não muda os contadores do ano", async () => {
    const gone = await create("short", "Vai para a Lixeira", day(2));
    await create("short", "Fica", day(3), "done");
    await app.inject({ method: "DELETE", url: `/api/pdi/actions/${gone.id}`, headers, payload: "{}" });

    const res = await app.inject({ method: "GET", url: "/api/dashboard", headers: { host: headers.host } });
    const body = res.json();
    expect(body.pdi.todo).toEqual([]);
    expect(body.pdi.blocks[0]).toEqual({ term: "short", progress: 1, done: 1, total: 1 });
    expect(Object.keys(body.counters)).toEqual(["deliveries", "feedbacks", "coursesCompleted"]);
  });
});
