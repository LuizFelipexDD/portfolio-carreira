// Regressão do ticket 003 (sugestão do Reviewer, decisão do PM; docs/reviews/003.md):
// 1. a limpeza nunca apaga a cópia recém-criada, mesmo com o relógio voltando no tempo;
// 2. se só a limpeza falhar, a cópia vale: backup() resolve e informa o erro da limpeza.
import type * as fs from "node:fs";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { openPortfolio, type Portfolio } from "./index.ts";

setSlowIoTimeout();

// Falha controlada só na remoção das pastas antigas marcadas pelo teste.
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

const pad = (n: number) => String(n).padStart(2, "0");
const nameOf = (t: Date) =>
  `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}_${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}`;

let root: string;
let backupDir: string;
let portfolio: Portfolio;

function seedOldBackups(count: number): string[] {
  mkdirSync(backupDir, { recursive: true });
  return Array.from({ length: count }, (_, i) => {
    const name = nameOf(new Date(2026, 0, 1 + i, 8, 0, 0));
    mkdirSync(join(backupDir, name));
    writeFileSync(join(backupDir, name, "portfolio.db"), "");
    return name;
  });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-003-regression-"));
  backupDir = join(root, "backups");
  portfolio = openPortfolio({ dataDir: join(root, "data") });
});

afterEach(() => {
  failing.clear();
  portfolio.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("003 · regressão · limpeza dos backups", () => {
  it("Dado 30 backups e o relógio voltando no tempo, quando sai um novo, então o novo fica e ainda são 30", async () => {
    const old = seedOldBackups(30);

    const result = await portfolio.backup(backupDir, { now: new Date(2019, 5, 1, 10, 0, 0) });

    const folders = readdirSync(backupDir).sort();
    expect(folders).toContain(result.name);
    expect(folders).toHaveLength(30);
    expect(folders).toEqual([result.name, ...old.slice(1)].sort());
  });

  it("Dado que a limpeza falha, quando faço o backup, então a cópia fica, backup() resolve e devolve o erro da limpeza", async () => {
    const old = seedOldBackups(30);
    failing.add(old[0] as string);

    const result = await portfolio.backup(backupDir, { now: new Date(2026, 11, 9, 13, 5, 7) });

    expect(readdirSync(backupDir)).toContain(result.name);
    expect(readdirSync(join(result.path))).toEqual(expect.arrayContaining(["portfolio.db", "manifest.json"]));
    expect(result.cleanupError).toBeInstanceOf(Error);
  });

  it("Dado que a limpeza dá certo, então não há erro de limpeza", async () => {
    seedOldBackups(30);

    const result = await portfolio.backup(backupDir, { now: new Date(2026, 11, 9, 13, 5, 7) });

    expect(result.cleanupError).toBeUndefined();
  });
});
