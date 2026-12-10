// Ticket 001 · Testes de aceitação na costura HTTP (Vitest + app.inject do Fastify).
// Só usa as rotas públicas /api/*. Cada teste sobe o app numa pasta de dados temporária própria.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";

const PORT = 3210;
const HOST = `localhost:${PORT}`;
const ORIGIN = `http://localhost:${PORT}`;

type App = Awaited<ReturnType<typeof buildApp>>;

let dataDir: string;
let app: App;

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-001-http-"));
  app = await buildApp({ dataDir, port: PORT });
});

afterEach(async () => {
  await app.close();
  rmSync(dataDir, { recursive: true, force: true });
});

function post(payload: unknown, headers: Record<string, string> = {}) {
  return app.inject({
    method: "POST",
    url: "/api/deliveries",
    headers: { host: HOST, origin: ORIGIN, ...headers },
    payload: payload as Record<string, unknown>,
  });
}

function get(url: string, headers: Record<string, string> = {}) {
  return app.inject({ method: "GET", url, headers: { host: HOST, ...headers } });
}

async function deliveriesCount(): Promise<number> {
  const res = await get("/api/deliveries");
  expect(res.statusCode).toBe(200);
  return res.json().length;
}

describe("001 · HTTP", () => {
  it("GET /api/health responde { ok: true }", async () => {
    const res = await get("/api/health");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
  });

  describe("Critério 1 · registrar pela API", () => {
    it("Dado data e título, quando faço POST /api/deliveries, então recebo 201 com a Entrega e ela aparece em GET", async () => {
      const res = await post({ date: "2026-12-09", title: "Deploy do serviço X" });

      expect(res.statusCode).toBe(201);
      expect(res.json()).toMatchObject({ id: expect.anything(), date: "2026-12-09", title: "Deploy do serviço X" });

      const list = (await get("/api/deliveries?year=2026")).json();
      expect(list).toEqual([expect.objectContaining({ title: "Deploy do serviço X" })]);
    });
  });

  describe("Critério 2 · sem título nada é gravado", () => {
    it.each([
      ["sem o campo", { date: "2026-12-09" }],
      ["vazio", { date: "2026-12-09", title: "" }],
      ["só espaços", { date: "2026-12-09", title: "   " }],
    ])("Dado título %s, quando faço POST, então recebo 400 com fields.title e nada é gravado", async (_caso, body) => {
      const res = await post(body);

      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ fields: { title: "Escreva um título para a Entrega." } });
      expect(await deliveriesCount()).toBe(0);
    });

    it("Dado data inválida, quando faço POST, então recebo 400 com fields.date", async () => {
      const res = await post({ date: "2026-02-30", title: "Data ruim" });

      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ fields: { date: "Escolha a data da Entrega." } });
      expect(await deliveriesCount()).toBe(0);
    });
  });

  describe("Critério 4 · contador do Painel", () => {
    it("Dado 2 Entregas em 2026 e 1 em 2025, quando faço GET /api/dashboard?year=2026, então deliveries é 2", async () => {
      for (const d of [
        { date: "2026-01-15", title: "A" },
        { date: "2026-10-01", title: "B" },
        { date: "2025-06-30", title: "C" },
      ]) {
        expect((await post(d)).statusCode).toBe(201);
      }

      const res2026 = await get("/api/dashboard?year=2026");
      expect(res2026.statusCode).toBe(200);
      expect(res2026.json()).toMatchObject({ counters: { deliveries: 2 } });

      expect((await get("/api/dashboard?year=2025")).json()).toMatchObject({ counters: { deliveries: 1 } });
    });

    it("Não inventa dados: a resposta do Painel no M0 não traz contadores além de deliveries com valor", async () => {
      await post({ date: "2026-01-15", title: "A" });
      const { counters } = (await get("/api/dashboard?year=2026")).json();

      // Contadores ainda sem tipo: ausentes ou null, nunca um número. Feedbacks existe desde o 201; Cursos desde o 202.
      for (const key of Object.keys(counters).filter(
        (k) => !["deliveries", "feedbacks", "coursesCompleted"].includes(k),
      )) {
        expect(counters[key] ?? null).toBeNull();
      }
    });
  });

  describe("Critério 6 · pedidos de outro site são recusados", () => {
    it.each([
      ["localhost", `localhost:${PORT}`],
      ["127.0.0.1", `127.0.0.1:${PORT}`],
    ])("Controle: Host %s da própria porta é aceito", async (_caso, host) => {
      expect((await get("/api/health", { host })).statusCode).toBe(200);
    });

    it.each([
      ["outro domínio", "evil.com"],
      ["outro domínio com a porta", `evil.com:${PORT}`],
      ["localhost em outra porta", "localhost:9999"],
      ["IP da rede", `192.168.0.10:${PORT}`],
    ])("Dado Host de %s, quando peço GET, então recebo 403", async (_caso, host) => {
      expect((await get("/api/health", { host })).statusCode).toBe(403);
      expect((await get("/api/deliveries", { host })).statusCode).toBe(403);
    });

    it("Dado Host estranho, quando faço POST com Origin certo, então recebo 403 e nada é gravado", async () => {
      const res = await post({ date: "2026-12-09", title: "Não deveria gravar" }, { host: "evil.com" });
      expect(res.statusCode).toBe(403);
      expect(await deliveriesCount()).toBe(0);
    });

    it.each([
      ["de outro site", { origin: "http://evil.com" }],
      ["de localhost em outra porta", { origin: "http://localhost:5555" }],
      ["com https no lugar de http", { origin: `https://localhost:${PORT}` }],
    ])("Dado Origin %s, quando faço POST, então recebo 403 e nada é gravado", async (_caso, headers) => {
      const res = await post({ date: "2026-12-09", title: "Não deveria gravar" }, headers);

      expect(res.statusCode).toBe(403);
      expect(await deliveriesCount()).toBe(0);
    });

    it("Dado POST sem Origin, então recebo 403 e nada é gravado", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/deliveries",
        headers: { host: HOST },
        payload: { date: "2026-12-09", title: "Sem Origin" },
      });

      expect(res.statusCode).toBe(403);
      expect(await deliveriesCount()).toBe(0);
    });

    it("Controle: POST com Origin 127.0.0.1 da própria porta é aceito", async () => {
      const res = await post(
        { date: "2026-12-09", title: "Pelo IP" },
        { host: `127.0.0.1:${PORT}`, origin: `http://127.0.0.1:${PORT}` },
      );
      expect(res.statusCode).toBe(201);
    });
  });
});
