// Ticket 203 · Testes de aceitação na costura HTTP (escritos ANTES do código; ticket de risco).
// Contrato em docs/specs/tests/203.md: /api/outcomes (GET, POST 201, PUT /:id 200, DELETE /:id 204) com deliveryIds,
// 400 com fields em português, 404 na Lixeira, GET /api/outcomes/count?deliveryId=N, gancho Host/Origin (ADR 0005),
// Lixeira kind "outcome"; apagar e restaurar Entrega pelas rotas que já existem esconde e traz a ligação.
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";

const PORT = 3241;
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
  root = mkdtempSync(join(tmpdir(), "portfolio-203-http-"));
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
type Outcome = { id: number; description: string; deliveries: { id: number; title: string }[] };
const delivery = async (date: string, title: string) => {
  const res = await send("POST", "/api/deliveries", { date, title });
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as { id: number };
};
const create = async (body: Record<string, unknown>) => {
  const res = await send("POST", "/api/outcomes", body);
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as Outcome;
};
const list = async () => {
  const res = await get("/api/outcomes");
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as Outcome[];
};
const titles = async (id: number) => (await list()).find((o) => o.id === id)?.deliveries.map((d) => d.title);

describe("203 · HTTP · /api/outcomes", () => {
  it("Critério 1 e 3 · POST grava (201) sem Entrega e com 2 Entregas; GET lista com as Entregas ligadas", async () => {
    const a = await delivery("2026-03-10", "Deploy A");
    const b = await delivery("2026-07-01", "Mentoria B");
    const solo = await create({ date: "2026-11-01", description: "Sozinho" });
    const both = await create({
      date: "2026-12-01",
      description: "Com duas",
      metric: "40%",
      deliveryIds: [a.id, b.id],
    });
    expect(solo.deliveries).toEqual([]);
    expect(both).toMatchObject({ metric: "40%" });
    expect((await list()).map((o) => o.id)).toEqual([both.id, solo.id]);
    expect(await titles(both.id)).toEqual(["Mentoria B", "Deploy A"]);
  });

  it("Critério 2 e R4 · 400 em português para data, descrição e deliveryIds inválidos; nada grava", async () => {
    const res = await send("POST", "/api/outcomes", { description: "" });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      code: "validation",
      fields: { date: "Escolha a data do Resultado.", description: "Descreva o impacto." },
    });
    const bad = await send("POST", "/api/outcomes", { date: "2026-12-01", description: "x", deliveryIds: [424242] });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().fields.deliveryIds).toMatch(/[ãáéêíóõúç]|Entrega/);
    expect(await list()).toEqual([]);
  });

  it("Critério 3 · PUT liga mais, tira uma ou tira todas", async () => {
    const a = await delivery("2026-03-10", "A");
    const b = await delivery("2026-04-10", "B");
    const o = await create({ date: "2026-12-01", description: "x", deliveryIds: [a.id] });
    const put = (deliveryIds: number[]) =>
      send("PUT", `/api/outcomes/${o.id}`, { date: "2026-12-01", description: "x", deliveryIds });
    expect((await put([a.id, b.id])).statusCode).toBe(200);
    expect(await titles(o.id)).toEqual(["B", "A"]);
    expect((await put([b.id])).statusCode).toBe(200);
    expect(await titles(o.id)).toEqual(["B"]);
    expect((await put([])).statusCode).toBe(200);
    expect(await titles(o.id)).toEqual([]);
  });

  it("Critério 4, 5 e R3 · Apagar a Entrega a esconde; editar com [B]; restaurar a Entrega traz A de volta", async () => {
    const a = await delivery("2026-03-10", "A");
    const b = await delivery("2026-04-10", "B");
    const o = await create({ date: "2026-12-01", description: "x", deliveryIds: [a.id, b.id] });
    expect((await send("DELETE", `/api/deliveries/${a.id}`)).statusCode).toBe(204);
    expect(await titles(o.id)).toEqual(["B"]);
    const res = await send("PUT", `/api/outcomes/${o.id}`, {
      date: "2026-12-01",
      description: "y",
      deliveryIds: [b.id],
    });
    expect(res.statusCode, res.body).toBe(200);
    expect((await send("POST", `/api/trash/delivery/${a.id}/restore`)).statusCode).toBe(204);
    expect(await titles(o.id)).toEqual(["B", "A"]);
  });

  it("Critério 7 · GET /api/outcomes/count?deliveryId=N dá { count } com os Resultados ativos ligados", async () => {
    const a = await delivery("2026-03-10", "A");
    await create({ date: "2026-12-01", description: "1", deliveryIds: [a.id] });
    const gone = await create({ date: "2026-12-02", description: "2", deliveryIds: [a.id] });
    await create({ date: "2026-12-03", description: "3", deliveryIds: [a.id] });
    await send("DELETE", `/api/outcomes/${gone.id}`);
    const res = await get(`/api/outcomes/count?deliveryId=${a.id}`);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ count: 2 });
    expect((await get("/api/outcomes/count?deliveryId=999999")).json()).toEqual({ count: 0 });
  });

  it("Critério 6 · DELETE (204) leva à Lixeira como 'outcome'; restaurar volta igual, com as ligações", async () => {
    const a = await delivery("2026-03-10", "A");
    const o = await create({ date: "2026-12-01", description: "Reduzi o deploy", deliveryIds: [a.id] });
    const before = (await list())[0];
    expect((await send("DELETE", `/api/outcomes/${o.id}`)).statusCode).toBe(204);
    expect(await list()).toEqual([]);
    const trash = (await get("/api/trash")).json() as { kind: string; id: number; title: string }[];
    expect(trash).toContainEqual(expect.objectContaining({ kind: "outcome", id: o.id, title: "Reduzi o deploy" }));
    expect((await send("POST", `/api/trash/outcome/${o.id}/restore`)).statusCode).toBe(204);
    const after = (await list())[0];
    expect({ ...after, updatedAt: "" }).toEqual({ ...before, updatedAt: "" });
  });

  it("R6 · PUT e DELETE de Resultado na Lixeira ou inexistente dão 404", async () => {
    const o = await create({ date: "2026-12-01", description: "x" });
    await send("DELETE", `/api/outcomes/${o.id}`);
    expect((await send("PUT", `/api/outcomes/${o.id}`, { date: "2026-12-01", description: "y" })).statusCode).toBe(404);
    expect((await send("DELETE", `/api/outcomes/${o.id}`)).statusCode).toBe(404);
    expect((await send("DELETE", "/api/outcomes/99999")).statusCode).toBe(404);
  });

  describe("Gancho do ADR 0005 vale para as rotas novas", () => {
    it.each(["localhost:9999", "evil.example"])("GET /api/outcomes com Host %s dá 403", async (host) => {
      expect((await get("/api/outcomes", { host })).statusCode).toBe(403);
    });
    it.each([
      ["POST", "/api/outcomes"],
      ["PUT", "/api/outcomes/1"],
      ["DELETE", "/api/outcomes/1"],
    ] as const)("%s %s com Origin de outro site dá 403 e não grava", async (method, url) => {
      const res = await send(method, url, { date: "2026-12-01", description: "x" }, { origin: "http://evil.example" });
      expect(res.statusCode).toBe(403);
      expect(await list()).toEqual([]);
    });
  });
});
