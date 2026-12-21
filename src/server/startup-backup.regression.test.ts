// Regressão do ticket 003 (sugestão do Reviewer, decisão do PM; docs/reviews/003.md): na partida,
// falha no backup e falha só na limpeza (com a cópia feita) têm mensagens diferentes no log.
import type * as fs from "node:fs";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { buildApp } from "./app.ts";

setSlowIoTimeout();

const failing = new Set<string>();
vi.mock("node:fs", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs")>();
  return {
    ...real,
    rmSync: (path: fs.PathLike, options?: fs.RmOptions) => {
      if ([...failing].some((name) => String(path).endsWith(name))) {
        throw Object.assign(new Error(`EPERM: operation not permitted, rmdir '${String(path)}'`), { code: "EPERM" });
      }
      return real.rmSync(path, options);
    },
  };
});

type Line = { level: number; msg?: string };

let root: string;
let backupDir: string;
const toClose: Array<() => unknown> = [];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-003-startup-regression-"));
  backupDir = join(root, "backups");
});

afterEach(async () => {
  failing.clear();
  for (const close of toClose.splice(0).reverse()) await close();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

async function start(): Promise<Line[]> {
  const lines: Line[] = [];
  const app = await buildApp({
    dataDir: join(root, "data"),
    port: 3210,
    backupDir,
    now: () => new Date(2026, 11, 9, 13, 5, 7),
    logger: { level: "info", stream: { write: (line: string) => void lines.push(JSON.parse(line)) } },
  });
  toClose.push(() => app.close());
  return lines;
}

describe("003 · regressão · mensagens do backup na partida", () => {
  it("Dado que só a limpeza falha, quando o sistema liga, então o log diz que o backup foi feito e avisa da limpeza, sem dizer que o backup falhou", async () => {
    mkdirSync(backupDir, { recursive: true });
    for (let i = 1; i <= 30; i++) mkdirSync(join(backupDir, `2026-01-${String(i).padStart(2, "0")}_080000`));
    writeFileSync(join(backupDir, "2026-01-01_080000", "portfolio.db"), "");
    failing.add("2026-01-01_080000");

    const lines = await start();

    expect(readdirSync(backupDir)).toContain("2026-12-09_130507");
    const messages = lines.map((l) => String(l.msg ?? ""));
    expect(messages.some((m) => m.includes("Backup feito: 2026-12-09_130507"))).toBe(true);
    const warnings = lines.filter((l) => l.level === 40).map((l) => String(l.msg ?? ""));
    expect(warnings.some((m) => /cópias antigas/i.test(m))).toBe(true);
    expect(messages.some((m) => /não consegui fazer o backup/i.test(m))).toBe(false);
  });

  it("Dado que o backup falha, quando o sistema liga, então o aviso diz que o backup não foi feito", async () => {
    writeFileSync(backupDir, "não é pasta");

    const lines = await start();

    const warnings = lines.filter((l) => l.level === 40).map((l) => String(l.msg ?? ""));
    expect(warnings.some((m) => /não consegui fazer o backup/i.test(m))).toBe(true);
    expect(warnings.some((m) => /cópias antigas/i.test(m))).toBe(false);
  });
});
