// Ticket 203 · R5 (validação do Tester): a lista de Resultados lê tudo em no máximo 2 consultas,
// qualquer que seja o número de Resultados e de Entregas ligadas (sem "N+1").
// Conta as execuções de consultas do better-sqlite3 durante portfolio.outcomes.list().
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openPortfolio, type Portfolio } from "./index.ts";

type Outcomes = { create(input: unknown): { id: number }; list(): { deliveries: unknown[] }[] };

let dataDir: string;
let p: Portfolio;
const oc = () => (p as unknown as { outcomes: Outcomes }).outcomes;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-203-r5-"));
  p = openPortfolio({ dataDir });
});
afterEach(() => {
  vi.restoreAllMocks();
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

/** Executa fn e devolve quantas consultas de leitura (all/get/iterate/pluck via all) rodaram no meio. */
function countReads(fn: () => unknown): number {
  const probe = new Database(":memory:");
  const proto = Object.getPrototypeOf(probe.prepare("SELECT 1")) as Record<string, (...a: unknown[]) => unknown>;
  probe.close();
  let n = 0;
  for (const name of ["all", "get", "iterate"] as const) {
    const original = proto[name] as (...a: unknown[]) => unknown;
    vi.spyOn(proto, name).mockImplementation(function (this: unknown, ...args: unknown[]) {
      n += 1;
      return original.apply(this, args);
    });
  }
  try {
    fn();
  } finally {
    vi.restoreAllMocks();
  }
  return n;
}

it("R5 · 40 Resultados com até 10 Entregas cada (e Entregas na Lixeira): a lista usa no máximo 2 consultas", () => {
  const deliveries = Array.from({ length: 12 }, (_, i) =>
    p.deliveries.create({ date: `2026-01-${String(i + 1).padStart(2, "0")}`, title: `Entrega ${i + 1}` }),
  );
  for (let i = 0; i < 40; i++) {
    oc().create({
      date: `2026-02-${String((i % 28) + 1).padStart(2, "0")}`,
      description: `Resultado ${i}`,
      deliveryIds: deliveries.slice(0, (i % 10) + 1).map((d) => d.id),
    });
  }
  for (const d of deliveries.slice(0, 2)) p.deliveries.remove(d.id);

  let list: { deliveries: unknown[] }[] = [];
  const reads = countReads(() => {
    list = oc().list();
  });
  expect(list).toHaveLength(40);
  expect(list.some((o) => o.deliveries.length === 8)).toBe(true); // 10 ligadas, 2 na Lixeira escondidas
  expect(reads).toBeGreaterThan(0); // o contador enxerga as consultas
  expect(reads).toBeLessThanOrEqual(2);

  // O contador é sensível: duas listas contam o dobro.
  expect(
    countReads(() => {
      oc().list();
      oc().list();
    }),
  ).toBe(reads * 2);
});
