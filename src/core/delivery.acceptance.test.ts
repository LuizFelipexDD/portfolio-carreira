// Ticket 001 · Testes de aceitação na costura do Core (Vitest).
// Só usa a interface pública: openPortfolio, deliveries.create/list/remove, dashboard, close.
// Cada teste abre o Portfólio numa pasta temporária própria: nunca toca em /data nem em .data-dev.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio } from "./index.ts";

type Portfolio = Awaited<ReturnType<typeof openPortfolio>>;

let dataDir: string;
const opened: Portfolio[] = [];

async function open(): Promise<Portfolio> {
  const p = await openPortfolio({ dataDir });
  opened.push(p);
  return p;
}

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-001-core-"));
});

afterEach(async () => {
  for (const p of opened.splice(0)) await p.close?.();
  rmSync(dataDir, { recursive: true, force: true });
});

describe("001 · Core", () => {
  describe("Critério 3 · lista da mais recente para a mais antiga", () => {
    it("Dado Entregas em datas diferentes, quando listo, então a mais recente vem primeiro e, no mesmo dia, a criada por último vem antes", async () => {
      const p = await open();
      await p.deliveries.create({ date: "2026-03-01", title: "Março" });
      await p.deliveries.create({ date: "2026-11-20", title: "Novembro A" });
      await p.deliveries.create({ date: "2026-11-20", title: "Novembro B" });

      const list = await p.deliveries.list();

      expect(list.map((d) => d.title)).toEqual(["Novembro B", "Novembro A", "Março"]);
      expect(list.map((d) => d.date)).toEqual(["2026-11-20", "2026-11-20", "2026-03-01"]);
    });

    it("Dado uma Entrega apagada, quando listo, então ela não aparece", async () => {
      const p = await open();
      await p.deliveries.create({ date: "2026-05-10", title: "Fica" });
      const gone = await p.deliveries.create({ date: "2026-06-10", title: "Apagada" });

      await p.deliveries.remove(gone.id);

      expect((await p.deliveries.list()).map((d) => d.title)).toEqual(["Fica"]);
    });

    it("Dado Entregas de 2025 e 2026, quando listo com year 2026, então só vêm as de 2026", async () => {
      const p = await open();
      await p.deliveries.create({ date: "2025-12-31", title: "Ano passado" });
      await p.deliveries.create({ date: "2026-01-01", title: "Ano novo" });

      expect((await p.deliveries.list({ year: 2026 })).map((d) => d.title)).toEqual(["Ano novo"]);
    });
  });

  describe("Critério 2 · sem título nada é gravado (regra no Core)", () => {
    it.each([
      ["vazio", ""],
      ["só espaços", "   "],
    ])("Dado título %s, quando crio, então recebo o erro do campo title e nada é gravado", async (_caso, title) => {
      const p = await open();

      await expect(async () => p.deliveries.create({ date: "2026-12-09", title })).rejects.toMatchObject({
        code: "validation",
        fields: { title: "Escreva um título para a Entrega." },
      });
      expect(await p.deliveries.list()).toEqual([]);
    });

    it("Dado título com 201 caracteres, quando crio, então é recusado; com 200, é aceito", async () => {
      const p = await open();

      await expect(async () =>
        p.deliveries.create({ date: "2026-12-09", title: "a".repeat(201) }),
      ).rejects.toMatchObject({
        code: "validation",
        fields: { title: expect.any(String) },
      });
      await p.deliveries.create({ date: "2026-12-09", title: "a".repeat(200) });
      expect(await p.deliveries.list()).toHaveLength(1);
    });

    it.each([
      ["vazia", ""],
      ["inexistente", "2026-02-30"],
      ["fora do formato", "09/12/2026"],
    ])("Dado data %s, quando crio, então recebo o erro do campo date", async (_caso, date) => {
      const p = await open();

      await expect(async () => p.deliveries.create({ date, title: "Com data ruim" })).rejects.toMatchObject({
        code: "validation",
        fields: { date: "Escolha a data da Entrega." },
      });
      expect(await p.deliveries.list()).toEqual([]);
    });
  });

  describe("Critério 4 · contador do Painel (regra no Core)", () => {
    it("Dado 2 Entregas em 2026 e 1 em 2025, quando peço o Painel de 2026, então counters.deliveries é 2", async () => {
      const p = await open();
      await p.deliveries.create({ date: "2026-02-01", title: "A" });
      await p.deliveries.create({ date: "2026-08-15", title: "B" });
      await p.deliveries.create({ date: "2025-08-15", title: "C" });

      expect((await p.dashboard(2026)).counters.deliveries).toBe(2);
      expect((await p.dashboard(2025)).counters.deliveries).toBe(1);
    });

    it("Dado uma Entrega apagada, quando peço o Painel, então ela não conta", async () => {
      const p = await open();
      await p.deliveries.create({ date: "2026-02-01", title: "A" });
      const gone = await p.deliveries.create({ date: "2026-03-01", title: "B" });
      await p.deliveries.remove(gone.id);

      expect((await p.dashboard(2026)).counters.deliveries).toBe(1);
    });
  });

  describe("Critério 5 · os dados continuam depois de fechar e abrir", () => {
    it("Dado uma Entrega salva, quando fecho e abro de novo na mesma pasta de dados, então ela continua lá", async () => {
      const first = await open();
      const saved = await first.deliveries.create({ date: "2026-12-09", title: "Sobrevive ao reinício" });
      await first.close();
      opened.splice(opened.indexOf(first), 1);

      const second = await open();
      const list = await second.deliveries.list();

      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ id: saved.id, date: "2026-12-09", title: "Sobrevive ao reinício" });
    });
  });
});
