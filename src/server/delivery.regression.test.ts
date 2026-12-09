// Ticket 001 · Regressão dos achados 4 e 6 da revisão (docs/reviews/001.md).
// Escrito pelo FullStack e adotado pelo Tester. As mensagens ficam escritas por extenso,
// para que o teste pegue uma mudança de texto em vez de repetir a constante do código.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";

const PORT = 3210;
const HEADERS = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };
const TITLE_REQUIRED = "Escreva um título para a Entrega.";
const TITLE_TOO_LONG = "Use no máximo 200 caracteres no título.";
const DATE_REQUIRED = "Escolha a data da Entrega.";

let dataDir: string;
let app: Awaited<ReturnType<typeof buildApp>>;

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-001-reg-"));
  app = await buildApp({ dataDir, port: PORT });
});

afterEach(async () => {
  await app.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const post = (body: string) => app.inject({ method: "POST", url: "/api/deliveries", headers: HEADERS, payload: body });

async function savedTitles(): Promise<string[]> {
  const res = await app.inject({ method: "GET", url: "/api/deliveries", headers: { host: HEADERS.host } });
  expect(res.statusCode).toBe(200);
  return res.json().map((d: { title: string }) => d.title);
}

describe("001 · regressão da revisão", () => {
  it("Achado 4 · corpo em array devolve 400 com mensagens em português e nada é gravado", async () => {
    const res = await post("[]");

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ code: "validation", fields: { date: DATE_REQUIRED, title: TITLE_REQUIRED } });
    expect(await savedTitles()).toEqual([]);
  });

  it("Achado 6 · 200 emojis cabem no título e voltam inteiros; 201 são recusados sem gravar", async () => {
    const title = "👩‍💻".repeat(200);
    const ok = await post(JSON.stringify({ date: "2026-12-09", title }));
    expect(ok.statusCode).toBe(201);
    expect(ok.json().title).toBe(title);

    const tooLong = await post(JSON.stringify({ date: "2026-12-09", title: "🚀".repeat(201) }));
    expect(tooLong.statusCode).toBe(400);
    expect(tooLong.json().fields).toEqual({ title: TITLE_TOO_LONG });
    expect(await savedTitles()).toEqual([title]);
  });

  it("Achado 6 · letras com acento decomposto contam 1 cada (200 passa, 201 não)", async () => {
    const accented = "é".normalize("NFD");
    expect((await post(JSON.stringify({ date: "2026-12-09", title: accented.repeat(200) }))).statusCode).toBe(201);
    expect((await post(JSON.stringify({ date: "2026-12-09", title: accented.repeat(201) }))).statusCode).toBe(400);
  });
});
