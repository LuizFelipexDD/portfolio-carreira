// Ticket 101 · Testes de aceitação na costura HTTP (app.inject): editar, apagar, Lixeira, restaurar e purge na partida.
// Contrato em docs/specs/tests/101.md. Dados e cópias só em pastas temporárias (tmpdir = .tmp/ pelo vitest.config.ts).
// O relógio é falso só para Date (vi.useFakeTimers({ toFake: ["Date"] })) e também é passado em buildApp({ now }).
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "./app.ts";

const PORT = 3211;
const HOST = `localhost:${PORT}`;
const ORIGIN = `http://localhost:${PORT}`;
const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-10-01T12:00:00.000Z");
const projectBackups = join(import.meta.dirname, "..", "..", "backups");

type App = Awaited<ReturnType<typeof buildApp>>;
type TrashItem = { kind: string; id: number; title: string; deletedAt: string };
type Delivery = { id: number; date: string; title: string; createdAt: string; updatedAt: string };

let root: string;
let dataDir: string;
let app: App | undefined;
let projectBackupsBefore: string[] | null;

beforeAll(() => {
  projectBackupsBefore = existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null;
});

afterAll(() => {
  // A regra do usuário: nada de teste em ./backups (docs/TEAM.md).
  expect(existsSync(projectBackups) ? readdirSync(projectBackups).sort() : null).toEqual(projectBackupsBefore);
});

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-101-http-"));
  dataDir = join(root, "data");
  app = await buildApp({ dataDir, port: PORT });
});

afterEach(async () => {
  await app?.close();
  app = undefined;
  vi.useRealTimers();
  rmSync(root, { recursive: true, force: true });
});

function call(method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: unknown, headers = {}) {
  const unsafe = method !== "GET";
  return (app as App).inject({
    method,
    url,
    headers: {
      host: HOST,
      ...(unsafe ? { origin: ORIGIN, "content-type": "application/json" } : {}),
      ...headers,
    },
    ...(unsafe ? { payload: JSON.stringify(payload ?? {}) } : {}),
  });
}

async function create(title: string, date = "2026-12-09"): Promise<Delivery> {
  const res = await call("POST", "/api/deliveries", { date, title });
  expect(res.statusCode).toBe(201);
  return res.json();
}

async function list(): Promise<Delivery[]> {
  const res = await call("GET", "/api/deliveries");
  expect(res.statusCode).toBe(200);
  return res.json();
}

async function trash(): Promise<TrashItem[]> {
  const res = await call("GET", "/api/trash");
  expect(res.statusCode).toBe(200);
  return res.json();
}

async function count(year: number): Promise<number> {
  const res = await call("GET", `/api/dashboard?year=${year}`);
  expect(res.statusCode).toBe(200);
  return res.json().counters.deliveries;
}

async function remove(id: number) {
  const res = await call("DELETE", `/api/deliveries/${id}`, {});
  expect(res.statusCode, res.body).toBeGreaterThanOrEqual(200);
  expect(res.statusCode, res.body).toBeLessThan(300);
}

async function restart(options: { backupDir?: string; now?: Date }) {
  await app?.close();
  if (options.now) vi.setSystemTime(options.now);
  const now = options.now;
  app = await buildApp({ dataDir, port: PORT, backupDir: options.backupDir, ...(now ? { now: () => now } : {}) });
}

function rowIn(dbFile: string, id: number) {
  const db = new Database(dbFile, { readonly: true });
  try {
    return db.prepare("SELECT id, title FROM delivery WHERE id = ?").get(id);
  } finally {
    db.close();
  }
}

describe("101 · HTTP", () => {
  describe("Critério 1 · PUT /api/deliveries/:id", () => {
    it("Quando edito título e data, então recebo 200 com o valor novo, e a lista e o contador mudam", async () => {
      const d = await create("Título errado", "2025-11-20");

      const res = await call("PUT", `/api/deliveries/${d.id}`, { date: "2026-03-04", title: "Deploy do serviço X" });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ id: d.id, date: "2026-03-04", title: "Deploy do serviço X" });
      expect(await list()).toEqual([expect.objectContaining({ id: d.id, title: "Deploy do serviço X" })]);
      expect(await count(2025)).toBe(0);
      expect(await count(2026)).toBe(1);
    });
  });

  describe("Critério 2 · PUT com título vazio", () => {
    it("Então recebo 400 com a mesma mensagem do registro e nada muda", async () => {
      const d = await create("Original");

      const res = await call("PUT", `/api/deliveries/${d.id}`, { date: "2026-12-10", title: "  " });

      expect(res.statusCode).toBe(400);
      expect(res.json().fields?.title).toBe("Escreva um título para a Entrega.");
      expect(await list()).toEqual([d]);
    });
  });

  describe("Critério 3 · DELETE /api/deliveries/:id e GET /api/trash", () => {
    it("Quando apago (Origin, JSON e corpo {}), então a Entrega some da lista e do contador e aparece na Lixeira", async () => {
      const keep = await create("Fica");
      const gone = await create("Vai para a Lixeira");

      await remove(gone.id);

      expect((await list()).map((d) => d.id)).toEqual([keep.id]);
      expect(await count(2026)).toBe(1);
      expect(await trash()).toEqual([
        { kind: "delivery", id: gone.id, title: "Vai para a Lixeira", deletedAt: expect.any(String) },
      ]);
    });
  });

  describe("Critério 5 · POST /api/trash/:kind/:id/restore", () => {
    it("Quando restauro, então a Entrega volta igual para a lista e o contador, e sai da Lixeira", async () => {
      const d = await create("Volta igual");
      await remove(d.id);

      const res = await call("POST", `/api/trash/delivery/${d.id}/restore`, {});

      expect(res.statusCode, res.body).toBeGreaterThanOrEqual(200);
      expect(res.statusCode, res.body).toBeLessThan(300);
      const [back] = await list();
      expect({ ...back, updatedAt: "x" }).toEqual({ ...d, updatedAt: "x" });
      expect(await trash()).toEqual([]);
      expect(await count(2026)).toBe(1);
    });
  });

  describe("Risco 6 e 7 · 404 em português", () => {
    it("Editar, apagar ou restaurar um id que não existe dá 404 com mensagem sobre a Entrega", async () => {
      for (const res of [
        await call("PUT", "/api/deliveries/9999", { date: "2026-12-10", title: "Não existe" }),
        await call("DELETE", "/api/deliveries/9999", {}),
        await call("POST", "/api/trash/delivery/9999/restore", {}),
      ]) {
        expect(res.statusCode).toBe(404);
        expect(res.json().message).toMatch(/Entrega|Lixeira/);
      }
    });

    it("Editar ou apagar um item que está na Lixeira dá 404 e não muda nada", async () => {
      const d = await create("Na Lixeira");
      await remove(d.id);
      const before = await trash();

      for (const res of [
        await call("PUT", `/api/deliveries/${d.id}`, { date: "2026-12-10", title: "Mudou?" }),
        await call("DELETE", `/api/deliveries/${d.id}`, {}),
      ]) {
        expect(res.statusCode).toBe(404);
        expect(res.json().message).toMatch(/Entrega/);
      }
      expect(await trash()).toEqual(before);
    });
  });

  describe("Risco 7 · as rotas novas passam pelo gancho do ADR 0005", () => {
    it("DELETE sem Origin dá 403, PUT em texto dá 415, e a Entrega fica como estava", async () => {
      const d = await create("Protegida");

      const noOrigin = await (app as App).inject({
        method: "DELETE",
        url: `/api/deliveries/${d.id}`,
        headers: { host: HOST, "content-type": "application/json" },
        payload: "{}",
      });
      const asText = await call("PUT", `/api/deliveries/${d.id}`, "x", { "content-type": "text/plain" });

      expect(noOrigin.statusCode).toBe(403);
      expect(asText.statusCode).toBe(415);
      expect(await list()).toEqual([d]);
      expect(await trash()).toEqual([]);
    });
  });

  describe("Critério 6 e Risco 5 · purge na partida do servidor", () => {
    it("Dado um item com mais de 30 dias e outro com menos, quando o servidor liga com a cópia ok, então só o antigo sai, e ele está na cópia dessa partida", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(T0);
      const old = await create("Apagada há 31 dias");
      const recent = await create("Apagada há 29 dias");
      await remove(old.id);
      vi.setSystemTime(new Date(T0.getTime() + 2 * DAY));
      await remove(recent.id);
      const backupDir = join(root, "backups");

      await restart({ backupDir, now: new Date(T0.getTime() + 31 * DAY) });

      expect((await trash()).map((item) => item.id)).toEqual([recent.id]);
      const copies = readdirSync(backupDir);
      expect(copies).toHaveLength(1);
      expect(rowIn(join(backupDir, copies[0] ?? "", "portfolio.db"), old.id)).toEqual({
        id: old.id,
        title: "Apagada há 31 dias",
      });
    });

    it("Quando a cópia da partida falha, então nada sai de vez da Lixeira", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(T0);
      const old = await create("Sem cópia, fica");
      await remove(old.id);
      const blocked = join(root, "um-arquivo");
      writeFileSync(blocked, "não é pasta");

      await restart({ backupDir: blocked, now: new Date(T0.getTime() + 60 * DAY) });

      expect((await call("GET", "/api/health")).statusCode).toBe(200);
      expect((await trash()).map((item) => item.id)).toEqual([old.id]);
    });

    it("Quando o servidor liga sem pasta de cópias (sem backup), então nada sai de vez da Lixeira", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(T0);
      const old = await create("Sem backup, fica");
      await remove(old.id);

      await restart({ now: new Date(T0.getTime() + 60 * DAY) });

      expect((await trash()).map((item) => item.id)).toEqual([old.id]);
    });
  });
});
