// Ticket 801 · GET /api/prepare na costura HTTP: só leitura, período padrão, 400 por campo, Host (ADR 0005).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";

const PORT = 3801;
const HOST = `localhost:${PORT}`;
type App = Awaited<ReturnType<typeof buildApp>>;
let root: string;
let app: App;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-801-http-"));
  app = await buildApp({ dataDir: join(root, "data"), port: PORT, backupDir: join(root, "backups") });
});
afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true });
});

const get = (url: string, host = HOST) => app.inject({ method: "GET", url, headers: { host } });

describe("801 · HTTP · /api/prepare", () => {
  it("sem parâmetros devolve o período padrão (últimos 3 meses sem Avaliação) e os grupos vazios", async () => {
    const res = await get("/api/prepare");
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body.period.kind).toBe("last-3-months");
    expect(body.period.label).toMatch(/^De .+, os últimos 3 meses\.$/);
    expect(body.counts).toEqual({ deliveries: 0, praises: 0, improvements: 0, courses: 0, actions: 0 });
  });

  it("'Até' antes de 'De' vira 400 com a mensagem no campo", async () => {
    const res = await get("/api/prepare?period=dates&from=2026-05-10&to=2026-05-01");
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ code: "validation", fields: { to: "A data “Até” vem antes da data “De”." } });
  });

  it("Host estranho é recusado; POST não existe", async () => {
    expect((await get("/api/prepare", "evil.example:3801")).statusCode).toBe(403);
    const post = await app.inject({
      method: "POST",
      url: "/api/prepare",
      headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json" },
      payload: "{}",
    });
    expect(post.statusCode).toBe(404);
  });
});
