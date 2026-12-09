import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vitest/config";

// Temporários dos testes só dentro do projeto (docs/TEAM.md, "Arquivos só dentro do projeto"):
// os.tmpdir() lê TEMP/TMP (Windows) ou TMPDIR (Linux) a cada chamada, e os processos filhos herdam.
// Os testes continuam usando mkdtemp(tmpdir()) e apagando o que criam; .tmp/ fica fora do git.
const scratch = join(import.meta.dirname, ".tmp", "vitest");
mkdirSync(scratch, { recursive: true });

// Testes de regra, HTTP e MCP ficam ao lado do código (ARCHITECTURE). A tela fica com o Playwright.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    env: { TEMP: scratch, TMP: scratch, TMPDIR: scratch },
  },
});
