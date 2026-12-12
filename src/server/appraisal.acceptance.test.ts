// Ticket 602 · Testes de aceitação na costura HTTP (app.inject) das Avaliações (escritos ANTES do código).
// Contrato em docs/specs/tests/602.md: GET/POST /api/appraisals, PUT/DELETE /api/appraisals/:id, restaurar em
// /api/trash/appraisal/:id/restore, GET /api/dashboard traz lastAppraisal, erros 400 em português, Host/Origin (ADR 0005).
// Dados só em pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";

const PORT = 3621;
const HOST = `localhost:${PORT}`;
const ORIGIN = `http://localhost:${PORT}`;
type App = Awaited<ReturnType<typeof buildApp>>;
type Appraisal = {
  id: number;
  cycle: string;
  periodStart: string | null;
  periodEnd: string | null;
  grade: string | null;
  strengths: string | null;
  improvements: string | null;
  summary: string | null;
};

let root: string;
let dataDir: string;
let app: App;
const open = () => buildApp({ dataDir, port: PORT, backupDir: join(root, "backups") });

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-602-http-"));
  dataDir = join(root, "data");
  app = await open();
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
  const res = await send("POST", "/api/appraisals", body);
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as Appraisal;
};
const list = async () => {
  const res = await get("/api/appraisals");
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as Appraisal[];
};
const lastAppraisal = async () => (await get("/api/dashboard?year=2026")).json().lastAppraisal;

describe("602 · HTTP · /api/appraisals", () => {
  it("Critério 1 · POST grava (201) com todos os campos; GET lista; persiste ao reabrir o servidor", async () => {
    expect(await list()).toEqual([]);
    const a = await create({
      cycle: "Avaliação 2026-S1",
      periodStart: "2026-01-01",
      periodEnd: "2026-06-30",
      grade: "Acima",
      strengths: "Fortes",
      improvements: "A melhorar",
      summary: "Resumo",
    });
    expect(a).toMatchObject({ cycle: "Avaliação 2026-S1", periodEnd: "2026-06-30", grade: "Acima", summary: "Resumo" });
    await app.close();
    app = await open();
    expect(await list()).toMatchObject([{ id: a.id, cycle: "Avaliação 2026-S1", improvements: "A melhorar" }]);
  });

  it("Critério 1 · Só o ciclo é obrigatório; sem ciclo dá 400 { code: validation, fields } em português", async () => {
    expect(await create({ cycle: "Só ciclo" })).toMatchObject({ periodStart: null, grade: null, summary: null });
    for (const body of [{}, { cycle: "" }, { cycle: "   " }, { grade: "Acima" }]) {
      const res = await send("POST", "/api/appraisals", body);
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json()).toMatchObject({ code: "validation" });
      expect(Object.values(res.json().fields)).toContain("Escreva o ciclo da Avaliação.");
    }
    expect(await list()).toHaveLength(1);
  });

  it("Regra · 'Até' antes de 'De' dá 400 com a frase do Designer, nada é gravado", async () => {
    const res = await send("POST", "/api/appraisals", {
      cycle: "X",
      periodStart: "2026-06-30",
      periodEnd: "2026-01-01",
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("validation");
    expect(Object.values(res.json().fields)).toContain("A data “Até” vem antes da data “De”.");
    expect(await list()).toEqual([]);
  });

  it("Regra · Texto grande demais e data inexistente dão 400; ciclo repetido grava (201)", async () => {
    expect((await send("POST", "/api/appraisals", { cycle: "c".repeat(201) })).statusCode).toBe(400);
    expect((await send("POST", "/api/appraisals", { cycle: "X", summary: "s".repeat(5001) })).statusCode).toBe(400);
    expect((await send("POST", "/api/appraisals", { cycle: "X", periodEnd: "2026-02-30" })).statusCode).toBe(400);
    await create({ cycle: "Repetido" });
    await create({ cycle: "Repetido" });
    expect((await list()).map((a) => a.cycle)).toEqual(["Repetido", "Repetido"]);
  });

  it("Regra · GET lista na ordem Até, De, data do registro; empate pelo id maior", async () => {
    const soDe = await create({ cycle: "só De", periodStart: "2026-09-01" });
    const completa = await create({ cycle: "completa", periodStart: "2026-01-01", periodEnd: "2026-10-10" });
    const empate = await create({ cycle: "empate", periodEnd: "2026-09-01" });
    const semDatas = await create({ cycle: "sem datas" }); // data do registro = hoje (depois de 2026-12? ver abaixo)
    const ids = (await list()).map((a) => a.id);
    // Sem datas ordena pela data de criação (hoje, 2026-12 ou depois): vem primeiro. Os outros seguem Até/De.
    expect(ids).toEqual([semDatas.id, completa.id, empate.id, soDe.id]);
  });

  it("Critério 2 · PUT edita (200), mantém o id e persiste; 400 sem ciclo; 404 para id que não existe ou não é número", async () => {
    const a = await create({ cycle: "Antes", grade: "Dentro" });
    const res = await send("PUT", `/api/appraisals/${a.id}`, {
      cycle: "Depois",
      periodEnd: "2026-06-30",
      grade: "Acima",
      summary: "novo",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ id: a.id, cycle: "Depois", grade: "Acima", summary: "novo" });
    expect(await list()).toMatchObject([{ id: a.id, cycle: "Depois", periodEnd: "2026-06-30" }]);
    expect((await send("PUT", `/api/appraisals/${a.id}`, { cycle: "" })).statusCode).toBe(400);
    expect(
      (await send("PUT", `/api/appraisals/${a.id}`, { cycle: "X", periodStart: "2026-07-01", periodEnd: "2026-06-01" }))
        .statusCode,
    ).toBe(400);
    expect((await send("PUT", "/api/appraisals/99999", { cycle: "X" })).statusCode).toBe(404);
    expect((await send("PUT", "/api/appraisals/abc", { cycle: "X" })).statusCode).toBe(404);
  });

  it("Critério 3 · DELETE manda para a Lixeira (204), 404 na segunda; a Lixeira lista; restaurar volta (204) e 404 depois", async () => {
    const a = await create({ cycle: "Vai e volta", periodEnd: "2026-06-30", grade: "Acima" });
    expect((await send("DELETE", `/api/appraisals/${a.id}`)).statusCode).toBe(204);
    expect(await list()).toEqual([]);
    expect((await send("DELETE", `/api/appraisals/${a.id}`)).statusCode).toBe(404);
    expect((await send("PUT", `/api/appraisals/${a.id}`, { cycle: "mexeu" })).statusCode).toBe(404);
    const trash = (await get("/api/trash")).json() as { kind: string; id: number; title: string }[];
    expect(trash.find((i) => i.kind === "appraisal" && i.id === a.id)).toMatchObject({ title: "Vai e volta" });
    expect((await send("POST", `/api/trash/appraisal/${a.id}/restore`)).statusCode).toBe(204);
    expect(await list()).toMatchObject([{ id: a.id, cycle: "Vai e volta", grade: "Acima" }]);
    expect((await send("POST", `/api/trash/appraisal/${a.id}/restore`)).statusCode).toBe(404);
  });

  it("Critério 4 · /api/dashboard: lastAppraisal null sem Avaliação; depois ciclo e conceito da última; some na Lixeira", async () => {
    expect(await lastAppraisal()).toBeNull();
    await create({ cycle: "Antiga", periodEnd: "2026-01-31", grade: "Dentro" });
    const nova = await create({ cycle: "Nova", periodEnd: "2026-06-30", grade: "Acima" });
    expect(await lastAppraisal()).toMatchObject({ cycle: "Nova", grade: "Acima" });
    await send("DELETE", `/api/appraisals/${nova.id}`);
    expect(await lastAppraisal()).toMatchObject({ cycle: "Antiga", grade: "Dentro" });
    await send("POST", `/api/trash/appraisal/${nova.id}/restore`);
    expect(await lastAppraisal()).toMatchObject({ cycle: "Nova" });
  });

  it("Segurança · Sem Origin ou com Origin de fora, escrever é recusado (ADR 0005) e nada é gravado", async () => {
    const body = { cycle: "Invasora" };
    const noOrigin = await app.inject({
      method: "POST",
      url: "/api/appraisals",
      headers: { host: HOST, "content-type": "application/json" },
      payload: JSON.stringify(body),
    });
    expect(noOrigin.statusCode).toBeGreaterThanOrEqual(400);
    const evil = await send("POST", "/api/appraisals", body, { origin: "http://evil.example" });
    expect(evil.statusCode).toBeGreaterThanOrEqual(400);
    expect(await list()).toEqual([]);
  });
});
