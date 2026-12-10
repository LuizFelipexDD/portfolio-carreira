// Ticket 302 · Regra 8 e "Como o Tester prova" (HTTP): rotas novas de Objetivo, Ação com goalId, 404 e 409 em
// português, gancho de Host e Origin (ADR 0005), rota antiga PUT /api/pdi/goals/:term fora, Painel com goalText e
// barras iguais às do GET /api/pdi, e Objetivo que continua depois de reiniciar (critério 2).
// Banco numa pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";

const PORT = 3263;
const HOST = `localhost:${PORT}`;
const ORIGIN = `http://localhost:${PORT}`;
const TZ = "America/Sao_Paulo";

type App = Awaited<ReturnType<typeof buildApp>>;
type Method = "GET" | "POST" | "PUT" | "DELETE";
type Goal = { id: number; term: string; text: string };
type Action = { id: number; goalId: number; term: string; title: string };
type Block = {
  term: string;
  progress: number | null;
  done?: number;
  total?: number;
  goals: (Goal & { progress: number | null; total?: number; actions: Action[] })[];
};

let root: string;
let app: App;

const start = () => buildApp({ dataDir: join(root, "data"), port: PORT, timeZone: TZ });

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-302-http-"));
  app = await start();
});
afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true });
});

const send = (method: Method, url: string, payload?: unknown, extra: Record<string, string> = {}) =>
  app.inject({
    method,
    url,
    headers: { host: HOST, origin: ORIGIN, "content-type": "application/json", ...extra },
    ...(method === "GET" ? {} : { payload: JSON.stringify(payload ?? {}) }),
  });

async function goal(term: string, text: string): Promise<Goal> {
  const res = await send("POST", "/api/pdi/goals", { term, text });
  expect(res.statusCode).toBe(201);
  return res.json() as Goal;
}
async function action(goalId: number, title: string, dueDate = "2027-01-15"): Promise<Action> {
  const res = await send("POST", "/api/pdi/actions", { goalId, title, dueDate });
  expect(res.statusCode).toBe(201);
  return res.json() as Action;
}
const blocks = async () => ((await send("GET", "/api/pdi")).json() as { blocks: Block[] }).blocks;
const PT = /[ãçéíóúêà]/;

describe("302 · HTTP das rotas de Objetivo", () => {
  it("POST cria (201), PUT edita o texto, DELETE manda para a Lixeira (204); GET traz goals com as Ações", async () => {
    const g = await goal("short", "Melhorar a comunicação");
    expect(g).toMatchObject({ term: "short", text: "Melhorar a comunicação" });
    const a = await action(g.id, "Ler livro");
    expect(a).toMatchObject({ goalId: g.id, term: "short" });

    const put = await send("PUT", `/api/pdi/goals/${g.id}`, { text: "Falar melhor em reuniões" });
    expect(put.statusCode).toBe(200);
    expect(put.json()).toMatchObject({ id: g.id, text: "Falar melhor em reuniões", term: "short" });

    const short = (await blocks()).find((b) => b.term === "short");
    expect(short?.goals).toHaveLength(1);
    expect(short?.goals[0]).toMatchObject({ id: g.id, text: "Falar melhor em reuniões", total: 1, progress: 0 });
    expect(short?.goals[0]?.actions.map((x) => [x.id, x.goalId])).toEqual([[a.id, g.id]]);

    expect((await send("DELETE", `/api/pdi/goals/${g.id}`)).statusCode).toBe(204);
    expect((await blocks()).find((b) => b.term === "short")?.goals).toEqual([]);
    const trash = (await send("GET", "/api/trash")).json() as { kind: string; id: number }[];
    expect(trash.map((i) => [i.kind, i.id])).toEqual([["pdi_goal", g.id]]);
  });

  it("Texto vazio ou com 501 caracteres: 400 com fields.text em português; term inválido: 400", async () => {
    for (const text of ["", "   ", "a".repeat(501)]) {
      const res = await send("POST", "/api/pdi/goals", { term: "short", text });
      expect(res.statusCode).toBe(400);
      expect((res.json() as { fields: Record<string, string> }).fields.text).toMatch(PT);
    }
    expect((await send("POST", "/api/pdi/goals", { term: "xl", text: "Ok" })).statusCode).toBe(400);
    const g = await goal("medium", "Fica igual");
    expect((await send("PUT", `/api/pdi/goals/${g.id}`, { text: "" })).statusCode).toBe(400);
    expect((await blocks()).find((b) => b.term === "medium")?.goals.map((x) => x.text)).toEqual(["Fica igual"]);
  });

  it("Id inválido, inexistente ou na Lixeira dá 404 em português no PUT e no DELETE", async () => {
    const g = await goal("long", "Vai para a Lixeira");
    await send("DELETE", `/api/pdi/goals/${g.id}`);
    for (const id of [String(g.id), "999999", "abc", "0", "-1"]) {
      for (const method of ["PUT", "DELETE"] as const) {
        const res = await send(method, `/api/pdi/goals/${id}`, { text: "Novo" });
        expect(res.statusCode, `${method} ${id}`).toBe(404);
        expect((res.json() as { message: string }).message).toMatch(PT);
      }
    }
  });

  it("A rota antiga PUT /api/pdi/goals/short dá 404", async () => {
    expect((await send("PUT", "/api/pdi/goals/short", { goal: "Antigo" })).statusCode).toBe(404);
  });

  it.each([
    ["POST", "/api/pdi/goals"],
    ["PUT", "/api/pdi/goals/1"],
    ["DELETE", "/api/pdi/goals/1"],
  ] as const)("ADR 0005 · %s %s recusa Host e Origin errados", async (method, url) => {
    await goal("short", "Alvo");
    expect((await send(method, url, { term: "short", text: "x" }, { host: "evil.example" })).statusCode).toBe(403);
    expect((await send(method, url, { term: "short", text: "x" }, { origin: "http://evil.example" })).statusCode).toBe(
      403,
    );
    expect((await blocks()).find((b) => b.term === "short")?.goals.map((g) => g.text)).toEqual(["Alvo"]);
  });
});

describe("302 · HTTP das Ações com Objetivo", () => {
  it("Ação sem goalId ou com Objetivo na Lixeira: 400 com fields.goalId 'Escolha o Objetivo da Ação.'", async () => {
    const g = await goal("short", "Apagado");
    await send("DELETE", `/api/pdi/goals/${g.id}`);
    for (const body of [
      { title: "Ler", dueDate: "2027-01-15" },
      { term: "short", title: "Ler", dueDate: "2027-01-15" },
      { goalId: g.id, title: "Ler", dueDate: "2027-01-15" },
    ]) {
      const res = await send("POST", "/api/pdi/actions", body);
      expect(res.statusCode).toBe(400);
      expect((res.json() as { fields: Record<string, string> }).fields.goalId).toBe("Escolha o Objetivo da Ação.");
    }
  });

  it("Critério 9 · PUT da Ação move para Objetivo do mesmo prazo; outro prazo dá 400 em português", async () => {
    const g1 = await goal("short", "Um");
    const g2 = await goal("short", "Dois");
    const other = await goal("long", "Longe");
    const a = await action(g1.id, "Mover");
    const moved = await send("PUT", `/api/pdi/actions/${a.id}`, { goalId: g2.id });
    expect(moved.statusCode).toBe(200);
    expect(moved.json()).toMatchObject({ goalId: g2.id, term: "short" });
    const bad = await send("PUT", `/api/pdi/actions/${a.id}`, { goalId: other.id });
    expect(bad.statusCode).toBe(400);
    expect((bad.json() as { fields: Record<string, string> }).fields.goalId).toMatch(PT);
    const short = (await blocks()).find((b) => b.term === "short");
    expect(short?.goals.map((g) => g.actions.map((x) => x.id))).toEqual([[], [a.id]]);
  });

  it("Regra 6 · Restaurar Ação levada junto com o Objetivo: 409 'Restaure primeiro o Objetivo desta Ação.'", async () => {
    const g = await goal("medium", "Leva junto");
    const a = await action(g.id, "Levada");
    await send("DELETE", `/api/pdi/goals/${g.id}`);
    const res = await send("POST", `/api/trash/pdi_action/${a.id}/restore`);
    expect(res.statusCode).toBe(409);
    expect((res.json() as { message: string }).message).toBe("Restaure primeiro o Objetivo desta Ação.");
    expect((await send("POST", `/api/trash/pdi_goal/${g.id}/restore`)).statusCode).toBe(204);
    const medium = (await blocks()).find((b) => b.term === "medium");
    expect(medium?.goals[0]?.actions.map((x) => x.id)).toEqual([a.id]);
  });
});

describe("302 · Painel e reinício", () => {
  it("Critério 7 · todo traz goalId e goalText; barras do Painel iguais às do GET /api/pdi", async () => {
    const g1 = await goal("short", "Comunicação");
    const g2 = await goal("short", "Arquitetura");
    await action(g1.id, "Ler", "2027-01-10");
    const f = await action(g2.id, "Feita", "2027-02-10");
    await send("PUT", `/api/pdi/actions/${f.id}`, { status: "done" });
    const dash = (await send("GET", "/api/dashboard?year=2026")).json() as {
      pdi: { blocks: Omit<Block, "goals">[]; todo: (Action & { goalText: string })[] };
    };
    expect(dash.pdi.todo.map((t) => [t.title, t.goalId, t.goalText])).toEqual([["Ler", g1.id, "Comunicação"]]);
    for (const b of await blocks()) {
      const { goals: _goals, ...counts } = b;
      expect(dash.pdi.blocks.find((x) => x.term === b.term)).toEqual(counts);
    }
    expect(dash.pdi.blocks.find((b) => b.term === "short")).toMatchObject({ progress: 0.5, done: 1, total: 2 });
  });

  it("Critério 2 · O segundo Objetivo continua lá depois de reiniciar o sistema", async () => {
    await goal("short", "Primeiro");
    await goal("short", "Segundo");
    await app.close();
    app = await start();
    expect((await blocks()).find((b) => b.term === "short")?.goals.map((g) => g.text)).toEqual(["Primeiro", "Segundo"]);
  });
});
