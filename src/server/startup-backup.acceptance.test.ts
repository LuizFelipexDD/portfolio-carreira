// Ticket 003 · "Quando o sistema liga, sai um backup" na costura do servidor (buildApp + app.inject).
// Contrato em docs/specs/tests/003.md: buildApp({ dataDir, port, backupDir, now }) faz o backup antes de
// terminar a partida; se falhar, o sistema liga mesmo assim e registra um aviso (warn) no log.
// Pastas temporárias só: nunca toca em /data, .data-dev ou backups/ do projeto.
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio } from "../core/index.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { buildApp } from "./app.ts";

setSlowIoTimeout();

const PORT = 3210;
const HOST = `localhost:${PORT}`;
const ORIGIN = `http://${HOST}`;

let root: string;
let dataDir: string;
let backupDir: string;
const toClose: Array<() => unknown> = [];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-003-server-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
});

afterEach(async () => {
  for (const close of toClose.splice(0).reverse()) await close();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

/** Logger do Fastify que guarda as linhas em memória (JSON do pino). */
function memoryLogger() {
  const lines: Array<{ level: number; msg?: string; [key: string]: unknown }> = [];
  return {
    lines,
    logger: { level: "info", stream: { write: (line: string) => void lines.push(JSON.parse(line)) } },
  };
}

async function start(options: { now?: () => Date; logger?: ReturnType<typeof memoryLogger>["logger"] } = {}) {
  const app = await buildApp({ dataDir, port: PORT, backupDir, ...options });
  toClose.push(() => app.close());
  return app;
}

async function createDelivery(app: Awaited<ReturnType<typeof buildApp>>, date: string, title: string) {
  const res = await app.inject({
    method: "POST",
    url: "/api/deliveries",
    headers: { host: HOST, origin: ORIGIN, "content-type": "application/json" },
    payload: { date, title },
  });
  expect(res.statusCode).toBe(201);
}

describe("003 · Servidor · backup na partida", () => {
  it("Critério 1 · Dado 2 Entregas salvas, quando o sistema liga de novo, então aparece uma pasta AAAA-MM-DD_HHMMSS com a cópia, que abre e tem as mesmas 2 Entregas", async () => {
    // Primeira partida: grava 2 Entregas.
    const first = await start({ now: () => new Date(2026, 11, 8, 9, 0, 0) });
    await createDelivery(first, "2026-03-10", "Migrei o faturamento");
    await createDelivery(first, "2026-11-20", "Lancei o painel");
    await first.close();
    const before = readdirSync(backupDir);

    // Segunda partida: o backup novo tem as 2.
    await start({ now: () => new Date(2026, 11, 9, 13, 5, 7) });

    const created = readdirSync(backupDir).filter((n) => !before.includes(n));
    expect(created).toEqual(["2026-12-09_130507"]);

    const copyDir = join(root, "copy");
    mkdirSync(copyDir);
    copyFileSync(join(backupDir, "2026-12-09_130507", "portfolio.db"), join(copyDir, "portfolio.db"));
    const copy = openPortfolio({ dataDir: copyDir });
    toClose.push(() => copy.close());
    expect(copy.deliveries.list().map(({ date, title }) => ({ date, title }))).toEqual([
      { date: "2026-11-20", title: "Lancei o painel" },
      { date: "2026-03-10", title: "Migrei o faturamento" },
    ]);
  });

  it("Dado a primeira partida, sem dados, quando o sistema liga, então já sai um backup", async () => {
    await start({ now: () => new Date(2026, 0, 2, 3, 4, 5) });

    expect(readdirSync(backupDir)).toEqual(["2026-01-02_030405"]);
  });

  it("Dado que a pasta de backups não pode ser gravada, quando o sistema liga, então ele responde normalmente e avisa no log", async () => {
    writeFileSync(backupDir, "não é pasta");
    const { lines, logger } = memoryLogger();

    const app = await start({ now: () => new Date(2026, 11, 9, 13, 5, 7), logger });

    const health = await app.inject({ method: "GET", url: "/api/health", headers: { host: HOST } });
    expect(health.statusCode).toBe(200);
    await createDelivery(app, "2026-03-10", "Migrei o faturamento");

    const warnings = lines.filter((l) => l.level >= 40);
    expect(warnings.length, JSON.stringify(lines)).toBeGreaterThan(0);
    expect(warnings.some((l) => /backup/i.test(String(l.msg ?? "")))).toBe(true);
  });
});
