// Ticket 201 · Testes de aceitação na costura HTTP (escritos ANTES do código; ticket de risco).
// Contrato em docs/specs/tests/201.md: /api/feedbacks (GET, POST 201, PUT /:id, DELETE /:id 204), 400 com fields em
// português, 404 para item na Lixeira, mesmo gancho de Host/Origin (ADR 0005), Lixeira kind "feedback", Painel.
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";

const PORT = 3221;
const HOST = `localhost:${PORT}`;
const ORIGIN = `http://localhost:${PORT}`;
const projectBackups = join(import.meta.dirname, "..", "..", "backups");

type App = Awaited<ReturnType<typeof buildApp>>;
let root: string;
let app: App;
let projectBackupsBefore: string[] | null;

beforeAll(() => {
  projectBackupsBefore = existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null;
});
afterAll(() => {
  expect(existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null).toEqual(projectBackupsBefore);
});
beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-201-http-"));
  app = await buildApp({ dataDir: join(root, "data"), port: PORT, backupDir: join(root, "backups") });
});
afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true });
});

const send = (method: "POST" | "PUT" | "DELETE", url: string, payload: unknown = {}, headers = {}) =>
  app.inject({
    method,
    url,
    headers: { host: HOST, origin: ORIGIN, "content-type": "application/json", ...headers },
    payload: JSON.stringify(payload),
  });
const get = (url: string, headers = {}) => app.inject({ method: "GET", url, headers: { host: HOST, ...headers } });
const create = async (body: Record<string, unknown>) => {
  const res = await send("POST", "/api/feedbacks", body);
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as { id: number; said: string; type: string; date: string };
};
const count = async () => (await get("/api/dashboard?year=2026")).json().counters.feedbacks;

describe("201 · HTTP · /api/feedbacks", () => {
  it("Critério 1 e 3 · POST grava (201), GET lista do mais recente, tipo padrão praise, contador sobe", async () => {
    expect(await count()).toBe(0);
    const a = await create({ date: "2026-01-10", said: "Antigo" });
    const b = await create({
      date: "2026-11-10",
      said: "Novo",
      type: "improvement",
      context: "informal",
      giver: "Ana",
    });
    expect(a.type).toBe("praise");
    expect(b).toMatchObject({ type: "improvement", context: "informal", giver: "Ana" });
    const list = (await get("/api/feedbacks")).json() as { id: number }[];
    expect(list.map((f) => f.id)).toEqual([b.id, a.id]);
    expect(await count()).toBe(2);
  });

  it("Critério 2 · POST sem data e sem 'o que foi dito' dá 400 com aviso em português por campo e nada grava", async () => {
    const res = await send("POST", "/api/feedbacks", { said: "" });
    expect(res.statusCode).toBe(400);
    expect(res.json().fields).toEqual({ date: "Escolha a data do Feedback.", said: "Escreva o que foi dito." });
    expect((await get("/api/feedbacks")).json()).toEqual([]);
  });

  it("Critério 4 · PUT edita e a lista mostra o valor novo; PUT inválido dá 400", async () => {
    const f = await create({ date: "2026-11-10", said: "Antes" });
    const res = await send("PUT", `/api/feedbacks/${f.id}`, { date: "2026-11-11", said: "Depois" });
    expect(res.statusCode, res.body).toBe(200);
    expect((await get("/api/feedbacks")).json()[0]).toMatchObject({ id: f.id, said: "Depois", date: "2026-11-11" });
    expect((await send("PUT", `/api/feedbacks/${f.id}`, { date: "", said: "x" })).statusCode).toBe(400);
  });

  it("Critério 5 e 6 · DELETE (204) leva à Lixeira como 'feedback'; restaurar volta igual à lista e ao contador", async () => {
    const f = await create({ date: "2026-11-10", said: "Ficou claro", giver: "Bia", context: "appraisal" });
    const before = (await get("/api/feedbacks")).json()[0];
    expect((await send("DELETE", `/api/feedbacks/${f.id}`)).statusCode).toBe(204);
    expect((await get("/api/feedbacks")).json()).toEqual([]);
    expect(await count()).toBe(0);
    const trash = (await get("/api/trash")).json() as { kind: string; id: number; title: string }[];
    expect(trash).toContainEqual(expect.objectContaining({ kind: "feedback", id: f.id, title: "Ficou claro" }));

    expect((await send("POST", `/api/trash/feedback/${f.id}/restore`)).statusCode).toBe(204);
    const after = (await get("/api/feedbacks")).json()[0];
    expect({ ...after, updatedAt: "" }).toEqual({ ...before, updatedAt: "" });
    expect(await count()).toBe(1);
  });

  it("R3 · PUT e DELETE de Feedback na Lixeira ou inexistente dão 404", async () => {
    const f = await create({ date: "2026-11-10", said: "x" });
    await send("DELETE", `/api/feedbacks/${f.id}`);
    expect((await send("PUT", `/api/feedbacks/${f.id}`, { date: "2026-11-10", said: "y" })).statusCode).toBe(404);
    expect((await send("DELETE", `/api/feedbacks/${f.id}`)).statusCode).toBe(404);
    expect((await send("DELETE", "/api/feedbacks/99999")).statusCode).toBe(404);
  });

  describe("R3 · Gancho do ADR 0005 vale para as rotas novas", () => {
    it.each([
      ["GET", "localhost:9999"],
      ["GET", "evil.example"],
    ])("%s /api/feedbacks com Host %s dá 403", async (_m, host) => {
      expect((await get("/api/feedbacks", { host })).statusCode).toBe(403);
    });
    it.each([
      ["POST", "/api/feedbacks"],
      ["PUT", "/api/feedbacks/1"],
      ["DELETE", "/api/feedbacks/1"],
    ] as const)("%s %s com Origin de outro site dá 403 e não grava", async (method, url) => {
      const res = await send(method, url, { date: "2026-11-10", said: "x" }, { origin: "http://evil.example" });
      expect(res.statusCode).toBe(403);
      expect((await get("/api/feedbacks")).json()).toEqual([]);
    });
    it("POST sem Origin dá 403", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/feedbacks",
        headers: { host: HOST, "content-type": "application/json" },
        payload: JSON.stringify({ date: "2026-11-10", said: "x" }),
      });
      expect(res.statusCode).toBe(403);
    });
  });
});
