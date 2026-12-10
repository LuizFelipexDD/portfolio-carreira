// Ticket 202 · Testes de aceitação na costura HTTP (escritos ANTES do código; ticket de risco).
// Contrato em docs/specs/tests/202.md: /api/courses (GET, POST 201, PUT /:id 200, DELETE /:id 204), 400 com fields em
// português, 404 para item na Lixeira, mesmo gancho de Host/Origin (ADR 0005), Lixeira kind "course", Painel.
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";

const PORT = 3231;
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
  root = mkdtempSync(join(tmpdir(), "portfolio-202-http-"));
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
type Course = { id: number; name: string; status: string; completedOn: string | null; hours: number | null };
const create = async (body: Record<string, unknown>) => {
  const res = await send("POST", "/api/courses", body);
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as Course;
};
const list = async () => (await get("/api/courses")).json() as Course[];
const count = async (year = 2026) => (await get(`/api/dashboard?year=${year}`)).json().counters.coursesCompleted;

describe("202 · HTTP · /api/courses", () => {
  it("Critério 1 e 4 · POST grava (201); GET lista Em andamento primeiro; contador conta só Concluídos", async () => {
    expect(await count()).toBe(0);
    const a = await create({ name: "Antigo", status: "completed", completedOn: "2025-03-01", hours: 8 });
    const b = await create({ name: "Recente", status: "completed", completedOn: "2026-11-01" });
    const c = await create({ name: "Estudando", status: "in_progress", institution: "Alura" });
    expect(a).toMatchObject({ name: "Antigo", status: "completed", completedOn: "2025-03-01", hours: 8 });
    expect((await list()).map((x) => x.id)).toEqual([c.id, b.id, a.id]);
    expect(await count(2026)).toBe(2);
    expect(await count(2019)).toBe(2);
  });

  it("Critério 2 · POST sem nome dá 400 com aviso em português por campo e nada grava", async () => {
    const res = await send("POST", "/api/courses", { name: " ", status: "in_progress", hours: "40h" });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      code: "validation",
      fields: { name: "Escreva o nome do Curso.", hours: "Use só números, ex.: 40." },
    });
    expect(await list()).toEqual([]);
  });

  it("Critério 3 · Em andamento com data volta sem data; PUT para Em andamento limpa a data", async () => {
    expect((await create({ name: "A", status: "in_progress", completedOn: "2026-11-01" })).completedOn).toBeNull();
    const c = await create({ name: "B", status: "completed", completedOn: "2026-11-01" });
    const res = await send("PUT", `/api/courses/${c.id}`, {
      name: "B",
      status: "in_progress",
      completedOn: "2026-11-01",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ id: c.id, status: "in_progress", completedOn: null });
  });

  it("Critério 5 · PUT Em andamento → Concluído mostra o valor novo e sobe o contador; PUT inválido dá 400", async () => {
    const c = await create({ name: "Antes", status: "in_progress" });
    expect(await count()).toBe(0);
    const res = await send("PUT", `/api/courses/${c.id}`, {
      name: "Depois",
      status: "completed",
      completedOn: "2026-12-01",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect((await list())[0]).toMatchObject({ id: c.id, name: "Depois", completedOn: "2026-12-01" });
    expect(await count()).toBe(1);
    expect((await send("PUT", `/api/courses/${c.id}`, { name: "", status: "completed" })).statusCode).toBe(400);
  });

  it("Critério 6 · DELETE (204) leva à Lixeira como 'course'; restaurar volta igual à lista e ao contador", async () => {
    const c = await create({ name: "Excel avançado", status: "completed", completedOn: "2026-02-10", hours: 20 });
    const before = (await list())[0];
    expect((await send("DELETE", `/api/courses/${c.id}`)).statusCode).toBe(204);
    expect(await list()).toEqual([]);
    expect(await count()).toBe(0);
    const trash = (await get("/api/trash")).json() as { kind: string; id: number; title: string }[];
    expect(trash).toContainEqual(expect.objectContaining({ kind: "course", id: c.id, title: "Excel avançado" }));

    expect((await send("POST", `/api/trash/course/${c.id}/restore`)).statusCode).toBe(204);
    const after = (await list())[0];
    expect({ ...after, updatedAt: "" }).toEqual({ ...before, updatedAt: "" });
    expect(await count()).toBe(1);
  });

  it("R5 · PUT e DELETE de Curso na Lixeira ou inexistente dão 404", async () => {
    const c = await create({ name: "x", status: "in_progress" });
    await send("DELETE", `/api/courses/${c.id}`);
    expect((await send("PUT", `/api/courses/${c.id}`, { name: "y", status: "in_progress" })).statusCode).toBe(404);
    expect((await send("DELETE", `/api/courses/${c.id}`)).statusCode).toBe(404);
    expect((await send("DELETE", "/api/courses/99999")).statusCode).toBe(404);
  });

  describe("Gancho do ADR 0005 vale para as rotas novas", () => {
    it.each(["localhost:9999", "evil.example"])("GET /api/courses com Host %s dá 403", async (host) => {
      expect((await get("/api/courses", { host })).statusCode).toBe(403);
    });
    it.each([
      ["POST", "/api/courses"],
      ["PUT", "/api/courses/1"],
      ["DELETE", "/api/courses/1"],
    ] as const)("%s %s com Origin de outro site dá 403 e não grava", async (method, url) => {
      const res = await send(method, url, { name: "x", status: "in_progress" }, { origin: "http://evil.example" });
      expect(res.statusCode).toBe(403);
      expect(await list()).toEqual([]);
    });
  });
});
