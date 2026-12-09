// Ticket 101 · Bordas das rotas da Lixeira (FullStack): ids e tipos estranhos não mexem em nada.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { daysLeftInTrash } from "../web/format.ts";
import { buildApp } from "./app.ts";

const PORT = 3212;
const headers = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };

type App = Awaited<ReturnType<typeof buildApp>>;
let root: string;
let app: App;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-101-edge-"));
  app = await buildApp({ dataDir: join(root, "data"), port: PORT });
});

afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true });
});

const send = (method: "PUT" | "DELETE" | "POST", url: string, payload: unknown = {}) =>
  app.inject({ method, url, headers, payload: JSON.stringify(payload) });

async function createAndDelete(title: string) {
  const created = await send("POST", "/api/deliveries", { date: "2026-12-09", title });
  const { id } = created.json();
  expect((await send("DELETE", `/api/deliveries/${id}`)).statusCode).toBe(204);
  return id as number;
}

describe("101 · Bordas da Lixeira", () => {
  it("Restaurar com um tipo que não existe dá 404 e o item continua na Lixeira", async () => {
    const id = await createAndDelete("Fica na Lixeira");

    const res = await send("POST", `/api/trash/delivery_x/${id}/restore`);

    expect(res.statusCode).toBe(404);
    expect(res.json().message).toMatch(/Lixeira/);
    const trash = await app.inject({ method: "GET", url: "/api/trash", headers: { host: headers.host } });
    expect(trash.json().map((item: { id: number }) => item.id)).toEqual([id]);
  });

  it("Ids que não são inteiros positivos dão 404 em editar, apagar e restaurar", async () => {
    for (const bad of ["abc", "0", "-1", "1.5", "1e3", "99999999999999999999"]) {
      for (const res of [
        await send("PUT", `/api/deliveries/${bad}`, { date: "2026-12-10", title: "X" }),
        await send("DELETE", `/api/deliveries/${bad}`),
        await send("POST", `/api/trash/delivery/${bad}/restore`),
      ]) {
        expect(res.statusCode, `id ${bad}`).toBe(404);
      }
    }
  });

  it("A conta 'sai de vez em N dias' começa em 30 e chega a 0 no prazo", () => {
    const deletedAt = "2026-12-09T12:00:00.000Z";
    const t = Date.parse(deletedAt);
    const day = 24 * 60 * 60 * 1000;

    expect(daysLeftInTrash(deletedAt, t + 1000)).toBe(30);
    expect(daysLeftInTrash(deletedAt, t + 29 * day + 1000)).toBe(1);
    expect(daysLeftInTrash(deletedAt, t + 30 * day)).toBe(0);
  });
});
