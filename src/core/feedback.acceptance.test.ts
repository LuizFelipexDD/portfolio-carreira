// Ticket 201 · Testes de aceitação na costura do Core (escritos ANTES do código; ticket de risco).
// Contrato em docs/specs/tests/201.md: portfolio.feedbacks.{create,list,update,remove,count}, Lixeira com kind
// "feedback" (título = said), dashboard(year).counters.feedbacks sem filtro de ano, migração 0003 sem buraco.
// Dados só numa pasta temporária (vitest.config.ts aponta o tmpdir para .tmp/).
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidationError, openPortfolio, type Portfolio, TRASH_RETENTION_DAYS } from "./index.ts";

const DAY = 24 * 60 * 60 * 1000;

type Feedback = {
  id: number;
  date: string;
  giver: string | null;
  context: "one_on_one" | "appraisal" | "informal" | null;
  said: string;
  type: "praise" | "improvement";
  createdAt: string;
  updatedAt: string;
};
type Feedbacks = {
  create(input: unknown): Feedback;
  list(): Feedback[];
  update(id: number, input: unknown): Feedback | null;
  remove(id: number): boolean;
  count(): number;
};

let dataDir: string;
let p: Portfolio;
/** O tipo do core ainda não tem feedbacks; o acesso fica num ponto só para o teste falhar pelo motivo certo. */
const fb = () => (p as unknown as { feedbacks: Feedbacks }).feedbacks;
const counters = (year = 2026) => p.dashboard(year).counters as Record<string, number>;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-201-core-"));
  p = openPortfolio({ dataDir });
});
afterEach(() => {
  vi.useRealTimers();
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

function rawRow(id: number) {
  const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
  try {
    return db.prepare("SELECT * FROM feedback WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  } finally {
    db.close();
  }
}
function fieldsOf(fn: () => unknown): Record<string, string> {
  try {
    fn();
  } catch (error) {
    if (isValidationError(error)) return error.fields;
    throw error;
  }
  throw new Error("esperava ValidationError");
}
const inTrash = (id: number) => p.trash.list().find((i) => (i.kind as string) === "feedback" && i.id === id);
const pause = () => new Promise((r) => setTimeout(r, 5));

describe("201 · Core · Feedbacks", () => {
  it("Critério 1 · Com data e 'o que foi dito', o Feedback é gravado com os campos e entra na lista", () => {
    const f = fb().create({
      date: "2026-11-03",
      giver: "Ana (gestora)",
      context: "one_on_one",
      said: "Ótima condução",
    });
    expect(f).toMatchObject({
      date: "2026-11-03",
      giver: "Ana (gestora)",
      context: "one_on_one",
      said: "Ótima condução",
    });
    expect(f.id).toBeTypeOf("number");
    expect(
      fb()
        .list()
        .map((x) => x.id),
    ).toEqual([f.id]);
  });

  it("Critério 2 · Sem data e sem 'o que foi dito', recusa com aviso em português por campo e nada é gravado", () => {
    const fields = fieldsOf(() => fb().create({ said: "   " }));
    expect(fields.date).toBe("Escolha a data do Feedback.");
    expect(fields.said).toBe("Escreva o que foi dito.");
    expect(fieldsOf(() => fb().create({ date: "2026-02-30", said: "x" })).date).toBe("Escolha a data do Feedback.");
    expect(fieldsOf(() => fb().create(null)).said).toBe("Escreva o que foi dito.");
    expect(fb().list()).toEqual([]);
  });

  it("Critério 3 · Sem tipo, fica Elogio (praise); com Ponto de melhoria, fica improvement", () => {
    expect(fb().create({ date: "2026-11-01", said: "a" }).type).toBe("praise");
    expect(fb().create({ date: "2026-11-01", said: "b", type: "improvement" }).type).toBe("improvement");
  });

  it("Critério 3 · Tipo e contexto fora da lista são recusados em português; contexto vazio fica null", () => {
    const bad = fieldsOf(() => fb().create({ date: "2026-11-01", said: "a", type: "neutro", context: "jantar" }));
    expect(bad.type).toMatch(/[ãáéêíóõúç]|Escolha/);
    expect(bad.context).toMatch(/[ãáéêíóõúç]|Escolha/);
    expect(bad.type).not.toMatch(/invalid|expected/i);
    expect(fb().create({ date: "2026-11-01", said: "c" }).context).toBeNull();
    expect(fb().list()).toHaveLength(1);
  });

  it("Ordem · Do mais recente para o mais antigo (date DESC, id DESC)", () => {
    const a = fb().create({ date: "2026-01-05", said: "antigo" });
    const b = fb().create({ date: "2026-10-05", said: "novo 1" });
    const c = fb().create({ date: "2026-10-05", said: "novo 2" });
    expect(
      fb()
        .list()
        .map((x) => x.id),
    ).toEqual([c.id, b.id, a.id]);
  });

  it("Critério 4 · Editar grava o valor novo e valida igual a criar", async () => {
    const f = fb().create({ date: "2026-11-01", said: "antes", type: "praise" });
    await pause();
    const g = fb().update(f.id, { date: "2026-11-02", said: "depois", type: "improvement", giver: "Bruno" });
    expect(g).toMatchObject({ id: f.id, date: "2026-11-02", said: "depois", type: "improvement", giver: "Bruno" });
    expect(g?.updatedAt).not.toBe(f.updatedAt);
    expect(fieldsOf(() => fb().update(f.id, { date: "2026-11-02", said: "" })).said).toBe("Escreva o que foi dito.");
    expect(fb().list()[0]?.said).toBe("depois");
  });

  it("Critério 5 · Apagar só marca deleted_at; sai da lista e do contador; entra na Lixeira com título = said", () => {
    const f = fb().create({ date: "2026-11-01", said: "Você explicou muito bem" });
    expect(fb().count()).toBe(1);
    expect(fb().remove(f.id)).toBe(true);
    expect(rawRow(f.id)?.deleted_at).toBeTypeOf("string");
    expect(fb().list()).toEqual([]);
    expect(fb().count()).toBe(0);
    expect(counters().feedbacks).toBe(0);
    expect(inTrash(f.id)).toMatchObject({ kind: "feedback", title: "Você explicou muito bem" });
  });

  it("R3 · Editar ou apagar um Feedback da Lixeira devolve null/false (404) e não muda a linha", () => {
    const f = fb().create({ date: "2026-11-01", said: "x" });
    fb().remove(f.id);
    const before = rawRow(f.id);
    expect(fb().update(f.id, { date: "2026-11-09", said: "y" })).toBeNull();
    expect(fb().remove(f.id)).toBe(false);
    expect(fb().update(9999, { date: "2026-11-09", said: "y" })).toBeNull();
    expect(rawRow(f.id)).toEqual(before);
  });

  it("Critério 6 · Restaurar devolve a linha idêntica (exceto updated_at), à lista e ao contador", async () => {
    const f = fb().create({ date: "2026-11-01", giver: "Ana", context: "appraisal", said: "x", type: "improvement" });
    const original = rawRow(f.id);
    fb().remove(f.id);
    await pause();
    expect(p.trash.restore("feedback", f.id)).toBe(true);
    const back = rawRow(f.id);
    expect({ ...back, updated_at: "" }).toEqual({ ...original, updated_at: "" });
    expect(
      fb()
        .list()
        .map((x) => x.id),
    ).toEqual([f.id]);
    expect(fb().count()).toBe(1);
  });

  it("R4 · Purge: 30 dias + 1 s na Lixeira sai de vez; 29 dias e 23 h fica", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const t0 = new Date("2026-11-01T12:00:00.000Z");
    vi.setSystemTime(t0);
    const old = fb().create({ date: "2026-10-01", said: "velho" });
    const young = fb().create({ date: "2026-10-01", said: "novo" });
    fb().remove(old.id);
    vi.setSystemTime(new Date(t0.getTime() + 60 * 60 * 1000));
    fb().remove(young.id);

    const now = new Date(t0.getTime() + TRASH_RETENTION_DAYS * DAY + 1000);
    expect(p.trash.purge(now)).toBe(1);
    expect(rawRow(old.id)).toBeUndefined();
    expect(rawRow(young.id)).toBeDefined(); // apagado 1 h depois: está há 29 dias e 23 h
    expect(inTrash(young.id)).toBeDefined();
  });

  it("R5 · counters.feedbacks conta tudo, sem filtro de ano, e ignora a Lixeira", () => {
    fb().create({ date: "2019-05-01", said: "antigo" });
    fb().create({ date: "2026-05-01", said: "deste ano" });
    const gone = fb().create({ date: "2026-06-01", said: "apagado" });
    fb().remove(gone.id);
    expect(counters(2026).feedbacks).toBe(2);
    expect(counters(2019).feedbacks).toBe(2);
    expect(counters(2026).deliveries).toBe(0); // Entregas seguem por ano
  });
});

describe("201 · R1 e R2 · Migrações", () => {
  const dir = fileURLToPath(new URL("./migrations/", import.meta.url));
  const files = readdirSync(dir).filter((n) => /^\d{4}-.+\.sql$/.test(n));

  it("R2 · Os arquivos vão de 0001 a N, sem buraco nem número repetido", () => {
    const numbers = files.map((n) => Number(n.slice(0, 4))).sort((a, b) => a - b);
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    expect(files).toContain("0003-feedback.sql");
  });

  it("R1 · Banco novo tem a tabela feedback com as colunas e restrições do ticket, e user_version 3 ou mais", () => {
    const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
    try {
      const cols = (db.prepare("PRAGMA table_info(feedback)").all() as { name: string }[]).map((c) => c.name);
      expect(cols).toEqual([
        "id",
        "date",
        "giver",
        "context",
        "said",
        "type",
        "created_at",
        "updated_at",
        "deleted_at",
        "title", // 701: título opcional (migração 0010)
      ]);
      expect(db.pragma("user_version", { simple: true })).toBeGreaterThanOrEqual(3);
    } finally {
      db.close();
    }
  });
});
