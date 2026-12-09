// Configuração dos testes de tela (ADR 0006): Edge já instalado, nenhum navegador baixado.
// O servidor de dev sobe com uma pasta de dados temporária nova a cada execução,
// então os testes nunca tocam em /data (volume real) nem em ./.data-dev/.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const E2E_PORT = Number(process.env.E2E_PORT ?? 3299);
// A pasta é criada uma vez no processo principal e herdada pelos workers via E2E_DATA_DIR.
const ownsDataDir = !process.env.E2E_DATA_DIR;
const e2eDataDir = process.env.E2E_DATA_DIR ?? mkdtempSync(join(tmpdir(), "portfolio-e2e-"));
process.env.E2E_DATA_DIR = e2eDataDir;
if (ownsDataDir) {
  process.on("exit", () => {
    try {
      rmSync(e2eDataDir, { recursive: true, force: true });
    } catch {
      // No Windows o banco pode continuar travado por um instante; a pasta fica no %TEMP%.
    }
  });
}

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${E2E_PORT}`,
    channel: "msedge",
    timezoneId: "America/Sao_Paulo",
    locale: "pt-BR",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev",
    url: `http://localhost:${E2E_PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    // BACKUP_DIR dentro da pasta temporária: o backup da partida nunca cai em ./backups (backups reais).
    env: {
      DATA_DIR: e2eDataDir,
      BACKUP_DIR: join(e2eDataDir, "backups"),
      APP_PORT: String(E2E_PORT),
      TZ: "America/Sao_Paulo",
    },
  },
});
