// Ticket 702 · Costura do core: mergeOutcomes(db, now, ids?) em src/core/outcome-merge.ts (ADR 0011).
// Escrita ANTES do código. O módulo ainda não existe: o import é dinâmico por um caminho em variável, para o tsc
// aceitar o arquivo e o teste falhar pelo motivo certo (a função não existe). Dados só numa pasta temporária (.tmp/).
// Contrato assumido (a confirmar): mergeOutcomes(db: Database, now: Date, ids?: number[]) funde em UMA transação
// IMMEDIATE os Resultados com merged_at IS NULL (e, com ids, só esses), e não devolve nada que o teste use.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createV6WithOutcomes, V6 } from "../testing/v6-outcomes.ts";
import { isValidationError, openPortfolio, TRASH_RETENTION_DAYS } from "./index.ts";

const NOW = new Date(2026, 11, 12, 15, 0, 0);
const MODULE = "./outcome-merge.ts";
type Merge = (db: Database.Database, now: Date, ids?: number[]) => unknown;
async function merge(db: Database.Database, now: Date = NOW, ids?: number[]) {
  const mod = (await import(/* @vite-ignore */ MODULE)) as { mergeOutcomes?: Merge };
  if (typeof mod.mergeOutcomes !== "function") throw new Error("mergeOutcomes não existe em src/core/outcome-merge.ts");
  return ids === undefined ? mod.mergeOutcomes(db, now) : mod.mergeOutcomes(db, now, ids);
}

let dataDir: string;
let db: Database.Database;
beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-702-merge-"));
  createV6WithOutcomes(dataDir);
  openPortfolio({ dataDir, migration: "apply" }).close(); // migra SEM fundir (a fusão é do servidor)
  db = new Database(join(dataDir, "portfolio.db"));
});
afterEach(() => {
  db.close();
  rmSync(dataDir, { recursive: true, force: true });
});

type Row = Record<string, unknown>;
const q = (sql: string, ...args: unknown[]) => db.prepare(sql).all(...args) as Row[];
const one = (sql: string, ...args: unknown[]) => q(sql, ...args)[0] as Row;
const snapshot = () => ({
  delivery: q("SELECT * FROM delivery ORDER BY id"),
  outcome: q("SELECT * FROM outcome ORDER BY id"),
  links: q("SELECT * FROM outcome_delivery ORDER BY outcome_id, delivery_id"),
});

describe("702 · mergeOutcomes (core)", () => {
  it("Regra 2 · Funde todos os Resultados ativos pendentes e marca merged_at; o da Lixeira fica de fora", async () => {
    await merge(db);
    expect(one("SELECT result, result_metric FROM delivery WHERE id = 2")).toEqual({
      result: "Primeiro resultado\nSegundo resultado",
      result_metric: "10 clientes",
    });
    expect(q("SELECT id FROM outcome WHERE merged_at IS NULL").map((r) => r.id)).toEqual([7]);
    expect(q("SELECT count(*) AS n FROM delivery")[0]?.n).toBe(V6.deliveries.length + 2);
  });

  it("Regra 3 · Rodar de novo não duplica: o banco fica idêntico", async () => {
    await merge(db);
    const first = snapshot();
    await merge(db, new Date(2026, 11, 13, 9, 0, 0));
    expect(snapshot()).toEqual(first);
  });

  it("Regra 2 · Se a Entrega já tem texto, o Resultado entra numa linha a mais no fim, com a métrica do mesmo jeito", async () => {
    db.prepare("UPDATE delivery SET result = 'Já tinha texto', result_metric = '5 pontos' WHERE id = 2").run();
    await merge(db);
    expect(one("SELECT result, result_metric FROM delivery WHERE id = 2")).toEqual({
      result: "Já tinha texto\nPrimeiro resultado\nSegundo resultado",
      result_metric: "5 pontos\n10 clientes",
    });
  });

  it("Regra 4 · Falha no meio (erro injetado no 2º Resultado): o banco fica igual ao de antes e a próxima abertura termina o serviço", async () => {
    const before = snapshot();
    db.exec(
      `CREATE TRIGGER falha_injetada BEFORE UPDATE OF merged_at ON outcome WHEN NEW.id = 2
       BEGIN SELECT RAISE(ABORT, 'falha injetada'); END`,
    );
    await expect(Promise.resolve().then(() => merge(db))).rejects.toThrow(/falha injetada/);
    expect(snapshot()).toEqual(before); // nada pela metade: nem Entrega nova, nem texto, nem merged_at
    db.exec("DROP TRIGGER falha_injetada");
    await merge(db);
    expect(q("SELECT id FROM outcome WHERE merged_at IS NULL").map((r) => r.id)).toEqual([7]);
    expect(String(one("SELECT result FROM delivery WHERE id = 1").result)).toBe(
      "Cortou o tempo de deploy\nReaproveitado nas duas",
    );
  });

  it("Regra 5 · Com ids, só aqueles Resultados são fundidos", async () => {
    await merge(db, NOW, [1]);
    expect(one("SELECT result FROM delivery WHERE id = 1").result).toBe("Cortou o tempo de deploy");
    expect(one("SELECT result FROM delivery WHERE id = 2").result).toBeNull();
    expect(q("SELECT id FROM outcome WHERE merged_at IS NOT NULL").map((r) => r.id)).toEqual([1]);
  });

  it("Regra 6 · Lixeira: restaurar o Resultado funde na Entrega dele (uma vez só, mesmo restaurando de novo)", async () => {
    await merge(db);
    const p = openPortfolio({ dataDir });
    try {
      expect(p.trash.list().some((i) => i.kind === "outcome" && i.id === 7)).toBe(true);
      expect(p.trash.restore("outcome", 7)).toBe(true);
      p.trash.restore("outcome", 7); // segunda vez: nada de duplicar
    } finally {
      p.close();
    }
    expect(one("SELECT deleted_at, merged_at FROM outcome WHERE id = 7").deleted_at).toBeNull();
    expect(one("SELECT merged_at FROM outcome WHERE id = 7").merged_at).not.toBeNull();
    const text = String(one("SELECT result FROM delivery WHERE id = 1").result);
    expect(text).toBe("Cortou o tempo de deploy\nReaproveitado nas duas\nResultado na Lixeira");
    expect(String(one("SELECT result_metric FROM delivery WHERE id = 1").result_metric)).toBe("-40%\nR$ 5 mil\n7 bugs");
  });

  it("Regra 6 · Lixeira: o Resultado fica lá até o prazo e o purge de 30 dias o apaga sozinho, sem mexer na Entrega", async () => {
    await merge(db);
    const after = new Date(NOW.getTime() + (TRASH_RETENTION_DAYS + 1) * 86_400_000);
    const p = openPortfolio({ dataDir });
    try {
      expect(p.trash.purge(new Date(NOW.getTime() + 86_400_000))).toBe(0);
      expect(q("SELECT id FROM outcome WHERE id = 7")).toHaveLength(1);
      expect(p.trash.purge(after)).toBeGreaterThanOrEqual(1);
    } finally {
      p.close();
    }
    expect(q("SELECT id FROM outcome WHERE id = 7")).toHaveLength(0);
    expect(one("SELECT result FROM delivery WHERE id = 1").result).toBe(
      "Cortou o tempo de deploy\nReaproveitado nas duas",
    );
  });
});

describe("702 · Limites sem corte (core)", () => {
  const letters = (n: number) => "😀".repeat(n);
  let p: ReturnType<typeof openPortfolio>;
  beforeEach(() => {
    db.close();
    p = openPortfolio({ dataDir });
    db = new Database(join(dataDir, "portfolio.db"));
  });
  afterEach(() => p.close());
  const fields = (fn: () => unknown) => {
    try {
      fn();
    } catch (error) {
      if (isValidationError(error)) return error.fields as Record<string, string>;
      throw error;
    }
    return {};
  };
  type DeliveryApi = {
    create(i: unknown): { id: number } & Record<string, unknown>;
    update(id: number, i: unknown): Record<string, unknown> | null;
  };
  const deliveries = () => p.deliveries as unknown as DeliveryApi;

  it("Regra 8 · Entrega nova: result aceita 5000 e recusa 5001; resultMetric aceita 200 e recusa 201 (letras visíveis, emoji conta 1)", () => {
    const ok = deliveries().create({
      date: "2026-12-01",
      title: "Limite",
      result: letters(5000),
      resultMetric: letters(200),
    });
    expect(ok).toMatchObject({ result: letters(5000), resultMetric: letters(200) });
    const bad = fields(() =>
      deliveries().create({ date: "2026-12-01", title: "Longo", result: letters(5001), resultMetric: letters(201) }),
    );
    expect(Object.keys(bad).sort()).toEqual(["result", "resultMetric"]);
  });

  it("Regra 8 · Editar outro campo de uma Entrega com result de 6000 letras não corta nem recusa", () => {
    const { id } = deliveries().create({ date: "2026-12-01", title: "Antiga fundida" });
    db.prepare("UPDATE delivery SET result = ? WHERE id = ?").run(letters(6000), id);
    const edited = deliveries().update(id, { date: "2026-12-01", title: "Título novo" });
    expect(edited).toMatchObject({ title: "Título novo", result: letters(6000) });
    expect(one("SELECT result FROM delivery WHERE id = ?", id).result).toBe(letters(6000));
  });

  it("Regra 8 · Com result de 6000 letras gravado, o limite da edição é o maior entre 5000 e o tamanho gravado", () => {
    const { id } = deliveries().create({ date: "2026-12-01", title: "Antiga fundida" });
    db.prepare("UPDATE delivery SET result = ? WHERE id = ?").run(letters(6000), id);
    expect(deliveries().update(id, { date: "2026-12-01", title: "A", result: letters(6000) })).toMatchObject({
      result: letters(6000),
    }); // o mesmo texto inteiro passa
    expect(
      fields(() => deliveries().update(id, { date: "2026-12-01", title: "A", result: letters(6001) })),
    ).toHaveProperty("result");
    expect(deliveries().update(id, { date: "2026-12-01", title: "A", result: letters(10) })).toMatchObject({
      result: letters(10),
    });
    // Encurtado, o limite volta a ser o normal.
    expect(
      fields(() => deliveries().update(id, { date: "2026-12-01", title: "A", result: letters(5001) })),
    ).toHaveProperty("result");
  });

  it("Regra 8 · result null apaga o texto da Entrega", () => {
    const { id } = deliveries().create({ date: "2026-12-01", title: "Apagar", result: "algo", resultMetric: "1" });
    const edited = deliveries().update(id, { date: "2026-12-01", title: "Apagar", result: null, resultMetric: null });
    expect(edited).toMatchObject({ result: null, resultMetric: null });
  });
});
