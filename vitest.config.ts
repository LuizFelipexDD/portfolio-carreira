import { defineConfig } from "vitest/config";

// Testes de regra, HTTP e MCP ficam ao lado do código (ARCHITECTURE). A tela fica com o Playwright.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
