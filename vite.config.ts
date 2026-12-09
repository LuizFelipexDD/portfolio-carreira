import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// O Vite só compila a tela (ADR 0001). O servidor serve o resultado de dist/web.
export default defineConfig({
  root: fileURLToPath(new URL("./src/web", import.meta.url)),
  base: "/",
  publicDir: false,
  build: {
    outDir: fileURLToPath(new URL("./dist/web", import.meta.url)),
    emptyOutDir: true,
  },
});
