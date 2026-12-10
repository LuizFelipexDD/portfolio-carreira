// Ticket 203 · Testes de aceitação na costura do Core (escritos ANTES do código; ticket de risco).
// Contrato em docs/specs/tests/203.md: portfolio.outcomes.{create,list,update,remove,countByDelivery}; ligação com
// Entregas em outcome_delivery que nunca some ao apagar ou restaurar (ADR 0002); R3: editar não perde a ligação com
// Entrega na Lixeira; Lixeira com kind "outcome" (título = description); migração 0005 sem buraco.
// Dados só numa pasta temporária (vitest.config.ts aponta o tmpdir para .tmp/).
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidationError, openPortfolio, type Portfolio, TRASH_RETENTION_DAYS } from "./index.ts";

const DAY = 24 * 60 * 60 * 1000;

type Linked = { id: number; date: string; title: string };
type Outcome = {
  id: number;
  date: string;
  description: string;
  metric: string | null;
  deliveries: Linked[];
  createdAt: string;
  updatedAt: string;
};
type Outcomes = {
  create(input: unknown): Outcome;
  list(): Outcome[];
  update(id: number, input: unknown): Outcome | null;
  remove(id: number): boolean;
  countByDelivery(deliveryId: number): number;
};

let dataDir: string;
let p: Portfolio;
/** O tipo do core ainda não tem outcomes; o acesso fica num ponto só para o teste falhar pelo motivo certo. */
const oc = () => (p as unknown as { outcomes: Outcomes }).outcomes;
const restore = (kind: string, id: number) => p.trash.restore(kind as never, id);

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-203-core-"));
  p = openPortfolio({ dataDir });
});
afterEach(() => {
  vi.useRealTimers();
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

function sql<T>(query: string, ...args: unknown[]): T {
  const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
  try {
    return db.prepare(query).all(...args) as T;
  } finally {
    db.close();
  }
}
const rawOutcome = (id: number) =>
  sql<Record<string, unknown>[]>("SELECT * FROM outcome WHERE id = ?", id)[0] as Record<string, unknown> | undefined;
const links = () =>
  sql<{ outcome_id: number; delivery_id: number }[]>(
    "SELECT outcome_id, delivery_id FROM outcome_delivery ORDER BY outcome_id, delivery_id",
  );
function fieldsOf(fn: () => unknown): Record<string, string> {
  try {
    fn();
  } catch (error) {
    if (isValidationError(error)) return error.fields;
    throw error;
  }
  throw new Error("esperava ValidationError");
}
const delivery = (date: string, title: string) => p.deliveries.create({ date, title });
const shown = (id: number) =>
  oc()
    .list()
    .find((o) => o.id === id)
    ?.deliveries.map((d) => d.title);
const PT = /[ãáàâéêíóôõúç]|Escolha|Escreva|Entrega/;
const pause = () => new Promise((r) => setTimeout(r, 5));

describe("203 · Core · Resultados", () => {
  it("Critério 1 · Com data e descrição, o Resultado é gravado mesmo sem Entrega e entra na lista", () => {
    const o = oc().create({ date: "2026-12-07", description: "Reduzi o tempo de deploy", metric: "40%" });
    expect(o).toMatchObject({ date: "2026-12-07", description: "Reduzi o tempo de deploy", metric: "40%" });
    expect(o.deliveries).toEqual([]);
    expect(oc().create({ date: "2026-12-07", description: "Sem métrica", metric: "  " }).metric).toBeNull();
    expect(oc().list()).toHaveLength(2);
  });

  it("Critério 2 · Sem data ou sem descrição, recusa em português por campo e nada é gravado", () => {
    const fields = fieldsOf(() => oc().create({ description: "   " }));
    expect(fields.date).toBe("Escolha a data do Resultado.");
    expect(fields.description).toBe("Descreva o impacto.");
    expect(fieldsOf(() => oc().create({ date: "2026-02-30", description: "x" })).date).toBe(
      "Escolha a data do Resultado.",
    );
    expect(fieldsOf(() => oc().create(null)).description).toBe("Descreva o impacto.");
    expect(oc().list()).toEqual([]);
  });

  it("Ordem · Do mais recente para o mais antigo (date DESC, id DESC)", () => {
    const a = oc().create({ date: "2026-01-05", description: "antigo" });
    const b = oc().create({ date: "2026-10-05", description: "novo 1" });
    const c = oc().create({ date: "2026-10-05", description: "novo 2" });
    expect(
      oc()
        .list()
        .map((x) => x.id),
    ).toEqual([c.id, b.id, a.id]);
  });

  it("Critério 3 · Liga 2 Entregas (mais recente primeiro, com id, data e título); repetidos viram um só", () => {
    const a = delivery("2026-03-10", "Deploy A");
    const b = delivery("2026-07-01", "Mentoria B");
    const o = oc().create({ date: "2026-12-01", description: "Impacto", deliveryIds: [a.id, b.id, a.id] });
    expect(o.deliveries).toEqual([
      { id: b.id, date: "2026-07-01", title: "Mentoria B" },
      { id: a.id, date: "2026-03-10", title: "Deploy A" },
    ]);
    expect(oc().list()[0]?.deliveries).toEqual(o.deliveries);
    expect(links()).toEqual([
      { outcome_id: o.id, delivery_id: a.id },
      { outcome_id: o.id, delivery_id: b.id },
    ]);
  });

  it("Critério 3 · Ao editar, liga mais, tira uma ou tira todas", async () => {
    const a = delivery("2026-03-10", "A");
    const b = delivery("2026-04-10", "B");
    const c = delivery("2026-05-10", "C");
    const o = oc().create({ date: "2026-12-01", description: "x", deliveryIds: [a.id] });
    await pause();
    const more = oc().update(o.id, { date: "2026-12-01", description: "x", deliveryIds: [a.id, b.id, c.id] });
    expect(more?.deliveries.map((d) => d.title)).toEqual(["C", "B", "A"]);
    expect(more?.updatedAt).not.toBe(o.updatedAt);
    expect(
      oc()
        .update(o.id, { date: "2026-12-01", description: "x", deliveryIds: [c.id] })
        ?.deliveries.map((d) => d.title),
    ).toEqual(["C"]);
    expect(oc().update(o.id, { date: "2026-12-01", description: "y", deliveryIds: [] })?.deliveries).toEqual([]);
    expect(links()).toEqual([]);
    expect(shown(o.id)).toEqual([]);
  });

  it("R4 · deliveryIds com Entrega na Lixeira, inexistente ou inválida: erro em português e nada é gravado", () => {
    const a = delivery("2026-03-10", "A");
    const gone = delivery("2026-03-11", "Na Lixeira");
    p.deliveries.remove(gone.id);
    for (const deliveryIds of [[gone.id], [99999], [0], [-1], [1.5], ["1"], "1"]) {
      const msg = fieldsOf(() => oc().create({ date: "2026-12-01", description: "x", deliveryIds })).deliveryIds;
      expect(msg, JSON.stringify(deliveryIds)).toMatch(PT);
      expect(msg).not.toMatch(/invalid|expected/i);
    }
    expect(oc().list()).toEqual([]);
    expect(links()).toEqual([]);

    const o = oc().create({ date: "2026-12-01", description: "ok", deliveryIds: [a.id] });
    const before = { row: rawOutcome(o.id), links: links() };
    expect(
      fieldsOf(() => oc().update(o.id, { date: "2026-12-02", description: "mudou", deliveryIds: [a.id, gone.id] }))
        .deliveryIds,
    ).toMatch(PT);
    expect({ row: rawOutcome(o.id), links: links() }).toEqual(before); // nada gravado, nem a descrição
  });

  it("Critério 4 e 5 · Apagar a Entrega a esconde do Resultado sem tocar a ligação; restaurar a traz de volta", () => {
    const a = delivery("2026-03-10", "A");
    const b = delivery("2026-04-10", "B");
    const o = oc().create({ date: "2026-12-01", description: "x", deliveryIds: [a.id, b.id] });
    const before = links();
    expect(p.deliveries.remove(a.id)).toBe(true);
    expect(shown(o.id)).toEqual(["B"]);
    expect(oc().list()).toHaveLength(1); // o Resultado continua
    expect(links()).toEqual(before); // a ligação não some (ADR 0002)
    expect(restore("delivery", a.id)).toBe(true);
    expect(shown(o.id)).toEqual(["B", "A"]);
  });

  it("R3 · Caso-chave: ligado a A e B; apaga A; edita com [B]; restaura A; mostra A e B", () => {
    const a = delivery("2026-03-10", "A");
    const b = delivery("2026-04-10", "B");
    const o = oc().create({ date: "2026-12-01", description: "x", deliveryIds: [a.id, b.id] });
    p.deliveries.remove(a.id);
    const edited = oc().update(o.id, { date: "2026-12-02", description: "editado", deliveryIds: [b.id] });
    expect(edited?.deliveries.map((d) => d.title)).toEqual(["B"]);
    restore("delivery", a.id);
    expect(shown(o.id)).toEqual(["B", "A"]);
  });

  it("R3 · Editar com [] enquanto A está na Lixeira tira só as ativas; ao restaurar, A volta sozinha", () => {
    const a = delivery("2026-03-10", "A");
    const b = delivery("2026-04-10", "B");
    const o = oc().create({ date: "2026-12-01", description: "x", deliveryIds: [a.id, b.id] });
    p.deliveries.remove(a.id);
    expect(oc().update(o.id, { date: "2026-12-01", description: "x", deliveryIds: [] })?.deliveries).toEqual([]);
    expect(links()).toEqual([{ outcome_id: o.id, delivery_id: a.id }]);
    restore("delivery", a.id);
    expect(shown(o.id)).toEqual(["A"]);
  });

  it("Critério 7 · countByDelivery conta os Resultados ativos ligados à Entrega", () => {
    const a = delivery("2026-03-10", "A");
    const b = delivery("2026-04-10", "B");
    expect(oc().countByDelivery(a.id)).toBe(0);
    oc().create({ date: "2026-12-01", description: "1", deliveryIds: [a.id] });
    oc().create({ date: "2026-12-02", description: "2", deliveryIds: [a.id, b.id] });
    const gone = oc().create({ date: "2026-12-03", description: "3", deliveryIds: [a.id] });
    oc().remove(gone.id);
    expect(oc().countByDelivery(a.id)).toBe(2);
    expect(oc().countByDelivery(b.id)).toBe(1);
    expect(oc().countByDelivery(99999)).toBe(0);
  });

  it("Critério 6 · Apagar o Resultado só marca deleted_at e vai à Lixeira; restaurar devolve igual, com as ligações", async () => {
    const a = delivery("2026-03-10", "A");
    const o = oc().create({ date: "2026-12-01", description: "Reduzi o tempo de deploy", deliveryIds: [a.id] });
    const original = { row: rawOutcome(o.id), links: links(), listed: oc().list()[0] };
    expect(oc().remove(o.id)).toBe(true);
    expect(rawOutcome(o.id)?.deleted_at).toBeTypeOf("string");
    expect(oc().list()).toEqual([]);
    expect(links()).toEqual(original.links);
    expect(p.trash.list().find((i) => (i.kind as string) === "outcome" && i.id === o.id)).toMatchObject({
      title: "Reduzi o tempo de deploy",
    });
    await pause();
    expect(restore("outcome", o.id)).toBe(true);
    expect({ ...rawOutcome(o.id), updated_at: "" }).toEqual({ ...original.row, updated_at: "" });
    expect({ ...oc().list()[0], updatedAt: "" }).toEqual({ ...original.listed, updatedAt: "" });
  });

  it("R6 · Editar ou apagar um Resultado da Lixeira devolve null/false e não muda nada", () => {
    const o = oc().create({ date: "2026-12-01", description: "x" });
    oc().remove(o.id);
    const before = rawOutcome(o.id);
    expect(oc().update(o.id, { date: "2026-12-09", description: "y" })).toBeNull();
    expect(oc().remove(o.id)).toBe(false);
    expect(oc().update(99999, { date: "2026-12-09", description: "y" })).toBeNull();
    expect(rawOutcome(o.id)).toEqual(before);
  });

  it("R6 · Purge: Entrega há 30 d + 1 s sai e o Resultado fica sem ela; Resultado purgado leva só as ligações dele", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const t0 = new Date("2026-11-01T12:00:00.000Z");
    vi.setSystemTime(t0);
    const a = delivery("2026-03-10", "A velha");
    const b = delivery("2026-04-10", "B fica");
    const keep = oc().create({ date: "2026-10-01", description: "fica", deliveryIds: [a.id, b.id] });
    const old = oc().create({ date: "2026-10-01", description: "vai", deliveryIds: [b.id] });
    p.deliveries.remove(a.id);
    oc().remove(old.id);

    expect(() => p.trash.purge(new Date(t0.getTime() + TRASH_RETENTION_DAYS * DAY + 1000))).not.toThrow();
    expect(shown(keep.id)).toEqual(["B fica"]);
    expect(rawOutcome(old.id)).toBeUndefined();
    expect(links()).toEqual([{ outcome_id: keep.id, delivery_id: b.id }]);
    expect(p.deliveries.list().map((d) => d.title)).toEqual(["B fica"]);
    expect(sql<unknown[]>("PRAGMA foreign_key_check")).toEqual([]);
  });
});

describe("203 · R1 · Migração 0005", () => {
  const dir = fileURLToPath(new URL("./migrations/", import.meta.url));
  const files = readdirSync(dir).filter((n) => /^\d{4}-.+\.sql$/.test(n));

  it("Os arquivos vão de 0001 a N, sem buraco (0004 do 202 antes), e 0005-outcome.sql existe", () => {
    const numbers = files.map((n) => Number(n.slice(0, 4))).sort((a, b) => a - b);
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    expect(files).toContain("0005-outcome.sql");
  });

  it("Banco novo tem outcome e outcome_delivery com as colunas, chaves CASCADE e índice em delivery_id", () => {
    const cols = (t: string) => sql<{ name: string }[]>(`PRAGMA table_info(${t})`).map((c) => c.name);
    expect(cols("outcome")).toEqual(["id", "date", "description", "metric", "created_at", "updated_at", "deleted_at"]);
    expect(cols("outcome_delivery")).toEqual(["outcome_id", "delivery_id"]);
    const fks = sql<{ table: string; from: string; on_delete: string }[]>("PRAGMA foreign_key_list(outcome_delivery)");
    expect(fks.map((f) => [f.table, f.from, f.on_delete]).sort()).toEqual([
      ["delivery", "delivery_id", "CASCADE"],
      ["outcome", "outcome_id", "CASCADE"],
    ]);
    const indexed = sql<{ name: string }[]>("PRAGMA index_list(outcome_delivery)").flatMap((i) =>
      sql<{ name: string }[]>(`PRAGMA index_info("${i.name}")`).map((c) => c.name),
    );
    expect(indexed).toContain("delivery_id");
    expect(cols("delivery")).toEqual([
      "id",
      "date",
      "title",
      "what_was_done",
      "value_delivered",
      "challenges",
      "how_solved",
      "created_at",
      "updated_at",
      "deleted_at",
    ]); // nenhum ALTER em delivery
    expect(sql<{ v: number }[]>("SELECT user_version AS v FROM pragma_user_version")[0]?.v).toBeGreaterThanOrEqual(5);
  });
});
