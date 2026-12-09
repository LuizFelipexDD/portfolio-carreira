// Ticket 003 · Regressão: o e2e nunca grava em ./backups (pasta dos backups reais, docs/TEAM.md).
// O servidor do e2e (playwright.config.ts) faz o backup da partida. Ele tem de cair em <E2E_DATA_DIR>/backups,
// e nada criado durante esta execução pode aparecer em ./backups.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const NAME = /^\d{4}-\d{2}-\d{2}_\d{6}(-\d+)?$/;
const projectBackups = join(import.meta.dirname, "..", "..", "backups");

test("003 · Regressão · Dado o servidor do e2e ligado, então o backup da partida fica na pasta temporária e nada novo surge em ./backups", async ({
  request,
}) => {
  expect((await request.get("/api/health")).status()).toBe(200);

  const dataDir = process.env.E2E_DATA_DIR ?? "";
  expect(dataDir, "E2E_DATA_DIR vem do playwright.config.ts").not.toBe("");
  const runBackups = join(dataDir, "backups");
  expect(existsSync(runBackups) ? readdirSync(runBackups).filter((n) => NAME.test(n)) : []).not.toEqual([]);

  // A pasta de dados do e2e nasce no começo da execução: tudo em ./backups criado depois dela é deste e2e.
  const runStart = statSync(dataDir).birthtimeMs || statSync(dataDir).mtimeMs;
  const created = existsSync(projectBackups)
    ? readdirSync(projectBackups).filter((n) => {
        const s = statSync(join(projectBackups, n));
        return (s.birthtimeMs || s.mtimeMs) >= runStart;
      })
    : [];
  expect(created, `./backups = ${projectBackups}`).toEqual([]);
});
