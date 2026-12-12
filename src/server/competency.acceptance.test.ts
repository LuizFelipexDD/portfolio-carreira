// Ticket 601a · Testes de aceitação na costura HTTP (app.inject) das Competências (escritos ANTES do código).
// Contrato em docs/specs/tests/601a.md: GET/POST /api/competencies, GET/PUT/DELETE /api/competencies/:id (o GET por
// id traz evidences e actions), restaurar em /api/trash/competency/:id/restore, erros 400 e 409 em português.
// Dados só em pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";

const PORT = 3611;
const headers = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };
type App = Awaited<ReturnType<typeof buildApp>>;
type Comp = { id: number; name: string; type: string; currentLevel: number | null; targetLevel: number | null };

let root: string;
let dataDir: string;
let app: App;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-601a-http-"));
  dataDir = join(root, "data");
  app = await buildApp({ dataDir, port: PORT, backupDir: join(root, "backups") });
});
afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true });
});

const call = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, body?: unknown) =>
  app.inject({ method, url, headers, ...(body === undefined ? {} : { payload: JSON.stringify(body) }) });
const create = async (body: unknown) => {
  const res = await call("POST", "/api/competencies", body);
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as Comp;
};
const python = () => create({ name: "Python", type: "technical", currentLevel: 3, targetLevel: 4 });
const link = (table: string, col: string, ownerId: number, competencyId: number) => {
  const db = new Database(join(dataDir, "portfolio.db"));
  try {
    db.prepare(`INSERT INTO ${table} (${col}, competency_id) VALUES (?, ?)`).run(ownerId, competencyId);
  } finally {
    db.close();
  }
};

describe("601a · API · Competências", () => {
  it("Critério 1 · POST cria (201), GET lista, e a Competência persiste ao reabrir o servidor", async () => {
    expect((await call("GET", "/api/competencies")).json()).toEqual([]);
    const c = await python();
    expect(c).toMatchObject({ name: "Python", type: "technical", currentLevel: 3, targetLevel: 4 });
    expect((await call("GET", "/api/competencies")).json()).toMatchObject([{ id: c.id, name: "Python" }]);
    await app.close();
    app = await buildApp({ dataDir, port: PORT, backupDir: join(root, "backups") });
    expect((await call("GET", "/api/competencies")).json()).toMatchObject([{ id: c.id, name: "Python" }]);
  });

  it("Critério 1 · Níveis opcionais viram null; nome e tipo faltando dão 400 com fields", async () => {
    expect(await create({ name: "Comunicação", type: "behavioral" })).toMatchObject({
      currentLevel: null,
      targetLevel: null,
    });
    const noName = await call("POST", "/api/competencies", { type: "technical" });
    expect(noName.statusCode).toBe(400);
    expect(noName.json()).toMatchObject({ code: "validation", fields: { name: "Escreva o nome da Competência." } });
    const noType = await call("POST", "/api/competencies", { name: "Go" });
    expect(noType.statusCode).toBe(400);
    expect(noType.json().fields).toHaveProperty("type");
  });

  it("Critério 9 · Níveis 0, 6 e 2,5 dão 400 'O nível vai de 1 a 5.'", async () => {
    for (const level of [0, 6, 2.5]) {
      for (const key of ["currentLevel", "targetLevel"]) {
        const res = await call("POST", "/api/competencies", { name: "X", type: "technical", [key]: level });
        expect(res.statusCode, `${key}=${level}`).toBe(400);
        expect(Object.values(res.json().fields)).toContain("O nível vai de 1 a 5.");
      }
    }
    expect((await call("GET", "/api/competencies")).json()).toEqual([]);
  });

  it("Nome repetido sem diferenciar maiúsculas: 400 'Já existe uma Competência com esse nome.', nunca erro cru", async () => {
    await python();
    for (const name of ["python", " PYTHON "]) {
      const res = await call("POST", "/api/competencies", { name, type: "technical" });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ code: "validation", fields: { name: "Já existe uma Competência com esse nome." } });
    }
  });

  it("Critério 6 · PUT edita nome, tipo e níveis; 404 se não existe; duplicar o nome de outra dá 400", async () => {
    const a = await python();
    const b = await create({ name: "Go", type: "technical" });
    const ok = await call("PUT", `/api/competencies/${a.id}`, {
      name: "Python 3",
      type: "behavioral",
      currentLevel: null,
      targetLevel: 5,
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({
      id: a.id,
      name: "Python 3",
      type: "behavioral",
      currentLevel: null,
      targetLevel: 5,
    });
    expect((await call("PUT", `/api/competencies/${b.id}`, { name: "python 3", type: "technical" })).statusCode).toBe(
      400,
    );
    expect((await call("PUT", "/api/competencies/9999", { name: "Z", type: "technical" })).statusCode).toBe(404);
    expect((await call("PUT", "/api/competencies/abc", { name: "Z", type: "technical" })).statusCode).toBe(404);
  });

  it("Critério 6 · DELETE vai para a Lixeira (204, kind 'competency'); restaurar (204) traz de volta; segunda vez 404", async () => {
    const c = await python();
    expect((await call("DELETE", `/api/competencies/${c.id}`)).statusCode).toBe(204);
    expect((await call("DELETE", `/api/competencies/${c.id}`)).statusCode).toBe(404);
    expect((await call("GET", "/api/competencies")).json()).toEqual([]);
    expect((await call("GET", `/api/competencies/${c.id}`)).statusCode).toBe(404);
    expect((await call("GET", "/api/trash")).json()).toMatchObject([{ kind: "competency", id: c.id, title: "Python" }]);
    expect((await call("POST", `/api/trash/competency/${c.id}/restore`)).statusCode).toBe(204);
    expect((await call("GET", "/api/competencies")).json()).toMatchObject([{ id: c.id, name: "Python" }]);
    expect((await call("POST", `/api/trash/competency/${c.id}/restore`)).statusCode).toBe(404);
  });

  it("Restaurar com o nome já em uso: 409 com a mensagem em português e o item continua na Lixeira", async () => {
    const old = await python();
    await call("DELETE", `/api/competencies/${old.id}`);
    await create({ name: "PYTHON", type: "technical" });
    const res = await call("POST", `/api/trash/competency/${old.id}/restore`);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({
      code: "conflict",
      message: "Já existe uma Competência com esse nome. Renomeie uma delas antes de restaurar.",
    });
    expect((await call("GET", "/api/trash")).json()).toMatchObject([{ kind: "competency", id: old.id }]);
  });

  it("Critérios 6 e 7 · GET por id traz as evidências (mais recente primeiro, sem a Lixeira) e some/volta com a Competência", async () => {
    const c = await python();
    const mk = async (url: string, body: unknown) => ((await call("POST", url, body)).json() as { id: number }).id;
    const d = await mk("/api/deliveries", { date: "2026-12-07", title: "Entrega P" });
    const f = await mk("/api/feedbacks", { date: "2026-11-20", said: "Bom código" });
    const k = await mk("/api/courses", { name: "Curso P", status: "completed", completedOn: "2026-12-01" });
    link("delivery_competency", "delivery_id", d, c.id);
    link("feedback_competency", "feedback_id", f, c.id);
    link("course_competency", "course_id", k, c.id);

    const detail = (await call("GET", `/api/competencies/${c.id}`)).json();
    expect(detail).toMatchObject({ id: c.id, name: "Python", actions: [] });
    expect(detail.evidences).toEqual([
      { kind: "delivery", id: d, title: "Entrega P", date: "2026-12-07" },
      { kind: "course", id: k, title: "Curso P", date: "2026-12-01" },
      { kind: "feedback", id: f, title: "Bom código", date: "2026-11-20" },
    ]);

    await call("DELETE", `/api/deliveries/${d}`);
    expect((await call("GET", `/api/competencies/${c.id}`)).json().evidences.map((e: { id: number }) => e.id)).toEqual([
      k,
      f,
    ]);

    await call("DELETE", `/api/competencies/${c.id}`);
    await call("POST", `/api/trash/competency/${c.id}/restore`);
    expect((await call("GET", `/api/competencies/${c.id}`)).json().evidences).toHaveLength(2);
  });

  it("Segurança · Competência sem Origin é recusada como as outras rotas (ADR 0005)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/competencies",
      headers: { host: headers.host, "content-type": "application/json" },
      payload: JSON.stringify({ name: "Y", type: "technical" }),
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect((await call("GET", "/api/competencies")).json()).toEqual([]);
  });
});
