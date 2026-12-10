// Ticket 202 · Testes de aceitação na costura do Core (escritos ANTES do código; ticket de risco).
// Contrato em docs/specs/tests/202.md: portfolio.courses.{create,list,update,remove,countCompleted}, Lixeira com kind
// "course" (título = name), dashboard(year).counters.coursesCompleted sem filtro de ano, migração 0004 sem buraco.
// Dados só numa pasta temporária (vitest.config.ts aponta o tmpdir para .tmp/).
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidationError, openPortfolio, type Portfolio, TRASH_RETENTION_DAYS } from "./index.ts";

const DAY = 24 * 60 * 60 * 1000;

type Course = {
  id: number;
  name: string;
  institution: string | null;
  status: "in_progress" | "completed";
  completedOn: string | null;
  hours: number | null;
  learned: string | null;
  createdAt: string;
  updatedAt: string;
};
type Courses = {
  create(input: unknown): Course;
  list(): Course[];
  update(id: number, input: unknown): Course | null;
  remove(id: number): boolean;
  countCompleted(): number;
};

let dataDir: string;
let p: Portfolio;
/** O tipo do core ainda não tem courses; o acesso fica num ponto só para o teste falhar pelo motivo certo. */
const cs = () => (p as unknown as { courses: Courses }).courses;
const counters = (year = 2026) => p.dashboard(year).counters as Record<string, number>;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-202-core-"));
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
    return db.prepare("SELECT * FROM course WHERE id = ?").get(id) as Record<string, unknown> | undefined;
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
const inTrash = (id: number) => p.trash.list().find((i) => (i.kind as string) === "course" && i.id === id);
const pause = () => new Promise((r) => setTimeout(r, 5));
const PT = /[ãáàâéêíóôõúç]|Escolha|Escreva|Use/;

describe("202 · Core · Cursos", () => {
  it("Critério 1 · Com nome e situação, o Curso é gravado com os campos e entra na lista", () => {
    const c = cs().create({
      name: "Arquitetura de software",
      institution: "Alura",
      status: "completed",
      completedOn: "2026-11-20",
      hours: 40,
      learned: "Camadas e limites",
    });
    expect(c).toMatchObject({
      name: "Arquitetura de software",
      institution: "Alura",
      status: "completed",
      completedOn: "2026-11-20",
      hours: 40,
      learned: "Camadas e limites",
    });
    expect(c.id).toBeTypeOf("number");
    expect(
      cs()
        .list()
        .map((x) => x.id),
    ).toEqual([c.id]);
    const only = cs().create({ name: "Só o nome", status: "in_progress" });
    expect(only).toMatchObject({ institution: null, hours: null, learned: null, completedOn: null });
  });

  it("Critério 2 · Sem nome (ou só espaços), recusa com 'Escreva o nome do Curso.' e nada é gravado", () => {
    expect(fieldsOf(() => cs().create({ name: "   ", status: "in_progress" })).name).toBe("Escreva o nome do Curso.");
    expect(fieldsOf(() => cs().create({ status: "completed" })).name).toBe("Escreva o nome do Curso.");
    expect(fieldsOf(() => cs().create(null)).name).toBe("Escreva o nome do Curso.");
    expect(cs().list()).toEqual([]);
  });

  it("Critério 2 · Situação fora da lista, carga horária não inteira ou não positiva e data inválida: português", () => {
    const status = fieldsOf(() => cs().create({ name: "x", status: "pausado" })).status;
    expect(status).toMatch(PT);
    expect(status).not.toMatch(/invalid|expected/i);
    for (const hours of [0, -3, 1.5, "quarenta"]) {
      expect(fieldsOf(() => cs().create({ name: "x", status: "in_progress", hours })).hours).toBe(
        "Use só números, ex.: 40.",
      );
    }
    const date = fieldsOf(() => cs().create({ name: "x", status: "completed", completedOn: "2026-02-30" })).completedOn;
    expect(date).toMatch(PT);
    expect(cs().list()).toEqual([]);
  });

  it("Critério 3 · Em andamento com data enviada grava sem data; Concluído guarda a data", () => {
    const a = cs().create({ name: "A", status: "in_progress", completedOn: "2026-11-01" });
    expect(a.completedOn).toBeNull();
    expect(rawRow(a.id)?.completed_on).toBeNull();
    const b = cs().create({ name: "B", status: "completed", completedOn: "2026-11-01" });
    expect(rawRow(b.id)?.completed_on).toBe("2026-11-01");
  });

  it("Critério 3 e 5 · Concluído → Em andamento limpa a data; Em andamento → Concluído sobe o contador", async () => {
    const c = cs().create({ name: "C", status: "completed", completedOn: "2026-10-10" });
    expect(cs().countCompleted()).toBe(1);
    await pause();
    const back = cs().update(c.id, { name: "C", status: "in_progress", completedOn: "2026-10-10" });
    expect(back).toMatchObject({ id: c.id, status: "in_progress", completedOn: null });
    expect(back?.updatedAt).not.toBe(c.updatedAt);
    expect(rawRow(c.id)?.completed_on).toBeNull();
    expect(cs().countCompleted()).toBe(0);
    expect(counters().coursesCompleted).toBe(0);
    cs().update(c.id, { name: "C novo", status: "completed", completedOn: "2026-12-01" });
    expect(counters().coursesCompleted).toBe(1);
    expect(cs().list()[0]).toMatchObject({ name: "C novo", completedOn: "2026-12-01" });
    expect(fieldsOf(() => cs().update(c.id, { name: "", status: "completed" })).name).toBe("Escreva o nome do Curso.");
  });

  it("Ordem · Em andamento primeiro (id DESC), depois Concluídos pela data de conclusão, da mais recente", () => {
    const old = cs().create({ name: "velho", status: "completed", completedOn: "2025-01-05" });
    const and1 = cs().create({ name: "andamento 1", status: "in_progress" });
    const newA = cs().create({ name: "novo A", status: "completed", completedOn: "2026-10-05" });
    const newB = cs().create({ name: "novo B", status: "completed", completedOn: "2026-10-05" });
    const and2 = cs().create({ name: "andamento 2", status: "in_progress" });
    expect(
      cs()
        .list()
        .map((x) => x.id),
    ).toEqual([and2.id, and1.id, newB.id, newA.id, old.id]);
  });

  it("Critério 4 e R6 · 2 Concluídos, 1 Em andamento e 1 Concluído na Lixeira dão 2, sem filtro de ano", () => {
    cs().create({ name: "a", status: "completed", completedOn: "2019-05-01" });
    cs().create({ name: "b", status: "completed", completedOn: "2026-05-01" });
    cs().create({ name: "c", status: "in_progress" });
    const gone = cs().create({ name: "d", status: "completed", completedOn: "2026-06-01" });
    cs().remove(gone.id);
    expect(cs().countCompleted()).toBe(2);
    expect(counters(2026).coursesCompleted).toBe(2);
    expect(counters(2019).coursesCompleted).toBe(2);
    expect(counters(2026).deliveries).toBe(0); // Entregas seguem por ano
  });

  it("Critério 6 · Apagar só marca deleted_at; sai da lista e do contador; entra na Lixeira com título = name", () => {
    const c = cs().create({ name: "Excel avançado", status: "completed", completedOn: "2026-11-01" });
    expect(cs().remove(c.id)).toBe(true);
    expect(rawRow(c.id)?.deleted_at).toBeTypeOf("string");
    expect(cs().list()).toEqual([]);
    expect(counters().coursesCompleted).toBe(0);
    expect(inTrash(c.id)).toMatchObject({ kind: "course", title: "Excel avançado" });
  });

  it("R5 · Editar ou apagar um Curso da Lixeira devolve null/false (404) e não muda a linha", () => {
    const c = cs().create({ name: "x", status: "in_progress" });
    cs().remove(c.id);
    const before = rawRow(c.id);
    expect(cs().update(c.id, { name: "y", status: "completed" })).toBeNull();
    expect(cs().remove(c.id)).toBe(false);
    expect(cs().update(9999, { name: "y", status: "completed" })).toBeNull();
    expect(rawRow(c.id)).toEqual(before);
  });

  it("Critério 6 · Restaurar devolve a linha idêntica (exceto updated_at), à lista e ao contador", async () => {
    const c = cs().create({
      name: "Kubernetes",
      institution: "Curso livre",
      status: "completed",
      completedOn: "2026-06-30",
      hours: 12,
      learned: "Pods",
    });
    const original = rawRow(c.id);
    cs().remove(c.id);
    await pause();
    expect(p.trash.restore("course" as never, c.id)).toBe(true);
    expect({ ...rawRow(c.id), updated_at: "" }).toEqual({ ...original, updated_at: "" });
    expect(
      cs()
        .list()
        .map((x) => x.id),
    ).toEqual([c.id]);
    expect(counters().coursesCompleted).toBe(1);
  });

  it("R5 · Purge: 30 dias + 1 s na Lixeira sai de vez; 29 dias e 23 h fica", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const t0 = new Date("2026-11-01T12:00:00.000Z");
    vi.setSystemTime(t0);
    const old = cs().create({ name: "velho", status: "in_progress" });
    const young = cs().create({ name: "novo", status: "in_progress" });
    cs().remove(old.id);
    vi.setSystemTime(new Date(t0.getTime() + 60 * 60 * 1000));
    cs().remove(young.id);
    expect(p.trash.purge(new Date(t0.getTime() + TRASH_RETENTION_DAYS * DAY + 1000))).toBe(1);
    expect(rawRow(old.id)).toBeUndefined();
    expect(inTrash(young.id)).toBeDefined();
  });
});

describe("202 · R1 · Migração 0004", () => {
  const dir = fileURLToPath(new URL("./migrations/", import.meta.url));
  const files = readdirSync(dir).filter((n) => /^\d{4}-.+\.sql$/.test(n));

  it("Os arquivos vão de 0001 a N, sem buraco, e 0004-course.sql existe", () => {
    const numbers = files.map((n) => Number(n.slice(0, 4))).sort((a, b) => a - b);
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    expect(files).toContain("0004-course.sql");
  });

  it("Banco novo tem a tabela course com as colunas do ticket, na ordem, e user_version 4 ou mais", () => {
    const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
    try {
      const cols = (db.prepare("PRAGMA table_info(course)").all() as { name: string }[]).map((c) => c.name);
      expect(cols).toEqual([
        "id",
        "name",
        "institution",
        "status",
        "completed_on",
        "hours",
        "learned",
        "created_at",
        "updated_at",
        "deleted_at",
      ]);
      expect(db.pragma("user_version", { simple: true })).toBeGreaterThanOrEqual(4);
    } finally {
      db.close();
    }
  });

  it("As restrições do banco seguram mesmo sem o core: Em andamento com data e carga 0 são recusados", () => {
    p.close();
    const db = new Database(join(dataDir, "portfolio.db"));
    try {
      const ins = db.prepare(
        "INSERT INTO course (name, status, completed_on, hours, created_at, updated_at) VALUES (?, ?, ?, ?, 'x', 'x')",
      );
      expect(() => ins.run("a", "in_progress", "2026-01-01", null)).toThrow(/CHECK/);
      expect(() => ins.run("a", "completed", null, 0)).toThrow(/CHECK/);
      expect(() => ins.run("a", "pausado", null, null)).toThrow(/CHECK/);
      expect(() => ins.run(null, "completed", null, null)).toThrow(/NOT NULL/);
    } finally {
      db.close();
      p = openPortfolio({ dataDir });
    }
  });
});
