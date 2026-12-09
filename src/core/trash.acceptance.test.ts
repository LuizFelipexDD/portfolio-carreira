// Ticket 101 · Testes de aceitação na costura do Core: editar Entrega, apagar para a Lixeira, restaurar e purge.
// Contrato em docs/specs/tests/101.md. Dados só numa pasta temporária (vitest.config.ts aponta o tmpdir para .tmp/).
// A leitura direta do portfolio.db (só leitura) prova as regras de risco "apagar só marca" e "restaurar devolve a linha".
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isValidationError, MESSAGES, openPortfolio, type Portfolio, TRASH_RETENTION_DAYS } from "./index.ts";

const DAY = 24 * 60 * 60 * 1000;

let dataDir: string;
let p: Portfolio;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-101-core-"));
  p = openPortfolio({ dataDir });
});

afterEach(() => {
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

/** Linha inteira da Entrega, lida direto do arquivo do banco (só leitura). */
function rawRow(id: number): Record<string, unknown> | undefined {
  const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
  try {
    return db.prepare("SELECT * FROM delivery WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  } finally {
    db.close();
  }
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

function trashed(id: number) {
  return p.trash.list().find((item) => item.kind === "delivery" && item.id === id);
}

/** Apaga e devolve o momento gravado em deletedAt. */
function removeAndGetDeletedAt(id: number): number {
  expect(p.deliveries.remove(id)).toBe(true);
  const item = trashed(id);
  expect(item, "a Entrega apagada aparece na Lixeira").toBeDefined();
  return Date.parse(item?.deletedAt ?? "");
}

describe("101 · Core", () => {
  describe("Critério 1 · editar", () => {
    it("Dada uma Entrega, quando edito título e data, então a lista e o contador mostram o valor novo", () => {
      const d = p.deliveries.create({ date: "2025-11-20", title: "Título errado" });
      expect(p.dashboard(2025).counters.deliveries).toBe(1);

      const updated = p.deliveries.update(d.id, { date: "2026-03-04", title: "  Deploy do serviço X  " });

      expect(updated).toMatchObject({ id: d.id, date: "2026-03-04", title: "Deploy do serviço X" });
      expect(p.deliveries.list()).toEqual([
        expect.objectContaining({ id: d.id, date: "2026-03-04", title: "Deploy do serviço X" }),
      ]);
      expect(p.dashboard(2025).counters.deliveries).toBe(0);
      expect(p.dashboard(2026).counters.deliveries).toBe(1);
      expect(updated?.createdAt).toBe(d.createdAt);
    });
  });

  describe("Critério 2 · editar com título vazio", () => {
    for (const [caso, title] of [
      ["vazio", ""],
      ["só com espaços", "   "],
    ] as const) {
      it(`Quando edito com título ${caso}, então vejo o mesmo aviso do registro e nada muda`, () => {
        const d = p.deliveries.create({ date: "2026-12-09", title: "Original" });
        const before = rawRow(d.id);

        let error: unknown;
        try {
          p.deliveries.update(d.id, { date: "2026-12-10", title });
        } catch (e) {
          error = e;
        }

        expect(isValidationError(error)).toBe(true);
        expect((error as { fields?: Record<string, string> }).fields?.title).toBe(MESSAGES.titleRequired);
        expect(rawRow(d.id)).toEqual(before);
      });
    }
  });

  describe("Critério 3 · apagar manda para a Lixeira", () => {
    it("Quando apago, então a Entrega some da lista e do contador e aparece na Lixeira com a data em que foi apagada", () => {
      const keep = p.deliveries.create({ date: "2026-12-01", title: "Fica" });
      const gone = p.deliveries.create({ date: "2026-12-09", title: "Vai para a Lixeira" });
      const t0 = Date.now();

      expect(p.deliveries.remove(gone.id)).toBe(true);

      const t1 = Date.now();
      expect(p.deliveries.list().map((d) => d.id)).toEqual([keep.id]);
      expect(p.dashboard(2026).counters.deliveries).toBe(1);
      expect(p.trash.list()).toEqual([
        { kind: "delivery", id: gone.id, title: "Vai para a Lixeira", deletedAt: expect.any(String) },
      ]);
      const deletedAt = trashed(gone.id)?.deletedAt ?? "";
      expect(new Date(Date.parse(deletedAt)).toISOString()).toBe(deletedAt); // ISO UTC de toISOString()
      expect(Date.parse(deletedAt)).toBeGreaterThanOrEqual(t0 - 1000);
      expect(Date.parse(deletedAt)).toBeLessThanOrEqual(t1 + 1000);
    });

    it("Risco 3 · Apagar só marca: a linha continua no banco, com deleted_at preenchido", () => {
      const d = p.deliveries.create({ date: "2026-12-09", title: "Marcada" });
      p.deliveries.remove(d.id);

      expect(rawRow(d.id)).toMatchObject({ id: d.id, title: "Marcada", deleted_at: expect.any(String) });
    });

    it("Risco 2 · A Lixeira lista do mais novo para o mais antigo", async () => {
      const a = p.deliveries.create({ date: "2026-12-01", title: "Primeira apagada" });
      const b = p.deliveries.create({ date: "2026-12-02", title: "Segunda apagada" });
      p.deliveries.remove(a.id);
      await pause();
      p.deliveries.remove(b.id);

      expect(p.trash.list().map((item) => item.title)).toEqual(["Segunda apagada", "Primeira apagada"]);
    });
  });

  describe("Risco 6 · item na Lixeira é só leitura", () => {
    it("Editar ou apagar de novo um item da Lixeira não muda nada", () => {
      const d = p.deliveries.create({ date: "2026-12-09", title: "Na Lixeira" });
      p.deliveries.remove(d.id);
      const before = rawRow(d.id);

      expect(p.deliveries.update(d.id, { date: "2026-12-10", title: "Mudou?" })).toBeNull();
      expect(p.deliveries.remove(d.id)).toBe(false);
      expect(rawRow(d.id)).toEqual(before);
    });

    it("Editar ou apagar uma Entrega que não existe devolve null / false", () => {
      expect(p.deliveries.update(9999, { date: "2026-12-10", title: "Não existe" })).toBeNull();
      expect(p.deliveries.remove(9999)).toBe(false);
    });
  });

  describe("Critério 5 · restaurar", () => {
    it("Quando restauro, então a Entrega volta para a lista e o contador, e a linha volta idêntica exceto updated_at", async () => {
      const d = p.deliveries.create({ date: "2026-12-09", title: "Volta igual" });
      const before = rawRow(d.id);
      p.deliveries.remove(d.id);
      await pause();

      expect(p.trash.restore("delivery", d.id)).toBe(true);

      const after = rawRow(d.id);
      expect({ ...after, updated_at: "x" }).toEqual({ ...before, updated_at: "x" });
      expect(after?.deleted_at).toBeNull();
      expect(p.trash.list()).toEqual([]);
      expect(p.deliveries.list()).toEqual([expect.objectContaining({ id: d.id, title: "Volta igual" })]);
      expect(p.dashboard(2026).counters.deliveries).toBe(1);
    });

    it("Restaurar o que não está na Lixeira (ativo ou inexistente) devolve false e não muda nada", () => {
      const d = p.deliveries.create({ date: "2026-12-09", title: "Ativa" });
      const before = rawRow(d.id);

      expect(p.trash.restore("delivery", d.id)).toBe(false);
      expect(p.trash.restore("delivery", 9999)).toBe(false);
      expect(rawRow(d.id)).toEqual(before);
    });
  });

  describe("Critério 6 · purge depois de 30 dias (relógio falso)", () => {
    it("Risco 4 · TRASH_RETENTION_DAYS é 30", () => {
      expect(TRASH_RETENTION_DAYS).toBe(30);
    });

    it("Um item com 30 dias + 1 s sai de vez; com 29 dias e 23 h fica", () => {
      const old = p.deliveries.create({ date: "2026-11-01", title: "Velha" });
      const deletedAt = removeAndGetDeletedAt(old.id);

      p.trash.purge(new Date(deletedAt + 29 * DAY + 23 * 60 * 60 * 1000));
      expect(trashed(old.id)).toBeDefined();
      expect(rawRow(old.id)).toBeDefined();

      p.trash.purge(new Date(deletedAt + 30 * DAY + 1000));
      expect(trashed(old.id)).toBeUndefined();
      expect(rawRow(old.id)).toBeUndefined();
    });

    it("No limite exato de 30 dias o item sai (deleted_at <= agora − 30 dias)", () => {
      const d = p.deliveries.create({ date: "2026-11-01", title: "No limite" });
      const deletedAt = removeAndGetDeletedAt(d.id);

      p.trash.purge(new Date(deletedAt + 30 * DAY));

      expect(rawRow(d.id)).toBeUndefined();
    });

    it("Os itens fora da Lixeira, e os restaurados, não mudam com o purge", () => {
      const active = p.deliveries.create({ date: "2026-10-01", title: "Ativa antiga" });
      const restored = p.deliveries.create({ date: "2026-10-02", title: "Restaurada" });
      p.deliveries.remove(restored.id);
      p.trash.restore("delivery", restored.id);
      const before = [rawRow(active.id), rawRow(restored.id)];

      p.trash.purge(new Date(Date.now() + 365 * DAY));

      expect([rawRow(active.id), rawRow(restored.id)]).toEqual(before);
      expect(p.deliveries.list()).toHaveLength(2);
    });
  });
});
