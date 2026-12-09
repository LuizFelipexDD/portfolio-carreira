// Regressão dos achados 4 e 6 da revisão do ticket 001 (docs/reviews/001.md).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MESSAGES } from "../core/index.ts";
import { buildApp } from "./app.ts";

const PORT = 3210;
const HEADERS = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };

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

describe("001 · regressão da revisão", () => {
  it("Achado 4 · corpo em array devolve 400 com mensagens em português nos campos", async () => {
    const res = await post("[]");

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({
      code: "validation",
      fields: { date: MESSAGES.dateRequired, title: MESSAGES.titleRequired },
    });
  });

  it("Achado 6 · 200 emojis cabem no título; 201 não cabem", async () => {
    const ok = await post(JSON.stringify({ date: "2026-12-09", title: "👩‍💻".repeat(200) }));
    expect(ok.statusCode).toBe(201);

    const tooLong = await post(JSON.stringify({ date: "2026-12-09", title: "🚀".repeat(201) }));
    expect(tooLong.statusCode).toBe(400);
    expect(tooLong.json().fields).toEqual({ title: MESSAGES.titleTooLong });
  });

  it("Achado 6 · letras com acento contam 1 cada", async () => {
    const res = await post(JSON.stringify({ date: "2026-12-09", title: "é".normalize("NFD").repeat(200) }));
    expect(res.statusCode).toBe(201);
  });
});
