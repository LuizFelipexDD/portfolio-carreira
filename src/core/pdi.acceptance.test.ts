// Ticket 102 · Testes de aceitação na costura do Core: PDI com 3 blocos, objetivo, Ações, progresso, atrasada e ordem.
// Contrato em docs/specs/tests/102.md. Banco novo numa pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts).
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isValidationError, openPortfolio, type Portfolio } from "./index.ts";

const TODAY = "2026-12-09";
const TERMS = ["short", "medium", "long"] as const;
type Term = (typeof TERMS)[number];

let dataDir: string;
let p: Portfolio;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-102-core-"));
  p = openPortfolio({ dataDir });
});

afterEach(() => {
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

// 302: o prazo passou a ter vários Objetivos e cada Ação fica debaixo de um. Os helpers abaixo mantêm a visão do 102:
// goal é o texto do 1º Objetivo do prazo e actions são as Ações de todos os Objetivos, na ordem do core.
const byDue = (a: { dueDate: string | null; id: number }, b: { dueDate: string | null; id: number }) =>
  a.dueDate === b.dueDate
    ? a.id - b.id
    : a.dueDate === null
      ? 1
      : b.dueDate === null
        ? -1
        : a.dueDate.localeCompare(b.dueDate);

const block = (term: Term) => {
  const found = p.pdi.get({ today: TODAY }).blocks.find((b) => b.term === term);
  if (!found) throw new Error(`bloco ${term} não veio`);
  return {
    ...found,
    goal: found.goals[0]?.text ?? null,
    actions: found.goals.flatMap((g) => g.actions).sort(byDue),
  };
};

/** 302: a Ação nasce num Objetivo; o helper cria um por prazo quando ainda não há. */
const goalOf = (term: Term) =>
  p.pdi.get({ today: TODAY }).blocks.find((b) => b.term === term)?.goals[0]?.id ??
  p.pdi.goals.create({ term, text: `Objetivo de teste (${term})` }).id;

const add = (term: Term, title: string, dueDate: string) =>
  p.pdi.actions.create({ goalId: goalOf(term), title, dueDate });

function rawAction(id: number) {
  const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
  try {
    return db.prepare("SELECT * FROM pdi_action WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  } finally {
    db.close();
  }
}

function validationFields(fn: () => unknown): Record<string, string> | undefined {
  try {
    fn();
  } catch (error) {
    if (isValidationError(error)) return error.fields;
    throw error;
  }
  return undefined;
}

describe("102 · Core", () => {
  describe("Risco 1 · migração 0002 num banco novo", () => {
    it("O banco novo chega à versão 2, com a única linha do PDI e as colunas de pdi_action", () => {
      const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
      try {
        expect(db.pragma("user_version", { simple: true })).toBe(6); // 302: a 0006 entra no banco novo
        expect(db.prepare("SELECT id FROM pdi").all()).toEqual([{ id: 1 }]);
        const columns = (db.prepare("PRAGMA table_info(pdi_action)").all() as { name: string }[]).map((c) => c.name);
        expect(columns).toEqual(
          expect.arrayContaining([
            "id",
            "pdi_id",
            "term",
            "title",
            "due_date",
            "status",
            "created_at",
            "updated_at",
            "deleted_at",
          ]),
        );
        expect(columns.some((c) => /compet/i.test(c))).toBe(false);
      } finally {
        db.close();
      }
    });

    it("O arquivo 0001-delivery.sql não muda (migração só aditiva, ADR 0007)", () => {
      const sql = readFileSync(new URL("./migrations/0001-delivery.sql", import.meta.url));
      // Hash do arquivo como está na main (8eadece), com finais de linha normalizados.
      const hash = createHash("sha256").update(sql.toString("utf8").replace(/\r\n/g, "\n")).digest("hex");
      expect(hash).toBe(ORIGINAL_0001_SHA256);
    });
  });

  describe("Critério 1 · PDI vazio", () => {
    it("Dado um PDI vazio, então vêm os 3 blocos, na ordem, sem objetivo, sem Ações e sem progresso", () => {
      // 302: sem objetivo agora é sem nenhum Objetivo na lista.
      expect(p.pdi.get({ today: TODAY }).blocks).toEqual(TERMS.map((term) => ({ term, progress: null, goals: [] })));
    });
  });

  describe("Critério 2 · objetivo", () => {
    it("Quando salvo o objetivo de um bloco, então ele continua lá depois de fechar e abrir de novo", () => {
      p.pdi.goals.create({ term: "medium", text: "  Chegar a Sênior  " }); // 302: Objetivo novo no lugar de setGoal
      p.close();
      p = openPortfolio({ dataDir });

      expect(block("medium").goal).toBe("Chegar a Sênior");
      expect(block("short").goal).toBeNull();
      expect(block("long").goal).toBeNull();
    });

    // 302 (critério 5): o Objetivo vazio ou só com espaços passou a ser recusado; o texto anterior fica.
    it("Objetivo vazio ou só com espaços é recusado e o anterior fica", () => {
      const g = p.pdi.goals.create({ term: "short", text: "Melhorar a comunicação" });
      expect(validationFields(() => p.pdi.goals.update(g.id, { text: "   " }))?.text).toBeDefined();

      expect(block("short").goal).toBe("Melhorar a comunicação");
    });
  });

  describe("Critério 3 · criar Ação", () => {
    it("Quando crio uma Ação com título e prazo, então ela aparece no bloco como A fazer, ordenada por prazo", () => {
      const late = add("short", "Curso de oratória", "2027-03-01");
      const soon = add("short", "Ler um livro", "2027-01-15");
      const sameDay = add("short", "Apresentar no time", "2027-01-15");

      expect(late).toMatchObject({ term: "short", title: "Curso de oratória", dueDate: "2027-03-01", status: "todo" });
      expect(block("short").actions.map((a) => a.id)).toEqual([soon.id, sameDay.id, late.id]);
      expect(block("medium").actions).toEqual([]);
    });
  });

  describe("Critério 4 · Ação inválida", () => {
    for (const [caso, input, field, message] of [
      ["sem título", { term: "short", title: "  ", dueDate: "2027-01-15" }, "title", "Escreva um título para a Ação."],
      ["sem prazo", { term: "short", title: "Ler um livro" }, "dueDate", "Escolha o prazo."],
      ["com prazo inválido", { term: "short", title: "Ler", dueDate: "2027-02-30" }, "dueDate", "Escolha o prazo."],
    ] as const) {
      it(`Quando crio uma Ação ${caso}, então vejo o aviso e nada é salvo`, () => {
        expect(validationFields(() => p.pdi.actions.create(input))?.[field]).toBe(message);
        expect(block("short").actions).toEqual([]);
      });
    }

    it("Um bloco que não existe é recusado e nada é salvo", () => {
      expect(
        validationFields(() => p.pdi.actions.create({ term: "xl", title: "Ler", dueDate: "2027-01-15" })),
      ).toBeDefined();
      expect(p.pdi.get({ today: TODAY }).blocks.flatMap((b) => b.goals.flatMap((g) => g.actions))).toEqual([]);
    });
  });

  describe("Critério 5 e Risco 4 · progresso do bloco", () => {
    it("Quando marco uma Ação como Feita, então o progresso do bloco é feitas ÷ total", () => {
      const a = add("long", "Certificação", "2028-01-01");
      add("long", "Projeto open source", "2028-06-01");
      expect(block("long").progress).toBe(0);

      expect(p.pdi.actions.update(a.id, { status: "done" })).toMatchObject({ id: a.id, status: "done" });

      expect(block("long").progress).toBe(0.5);
      expect(block("short").progress).toBeNull();
    });

    it("Em andamento não conta como feita", () => {
      const a = add("medium", "Liderar um projeto", "2027-06-01");
      p.pdi.actions.update(a.id, { status: "doing" });

      expect(block("medium").progress).toBe(0);
    });
  });

  describe("Critério 6 · editar e apagar Ação", () => {
    it("Quando edito uma Ação, então vejo o valor novo", () => {
      const a = add("short", "Título antigo", "2027-01-15");

      expect(p.pdi.actions.update(a.id, { title: "Título novo", dueDate: "2027-02-01" })).toMatchObject({
        id: a.id,
        title: "Título novo",
        dueDate: "2027-02-01",
        status: "todo",
      });
      expect(block("short").actions).toEqual([expect.objectContaining({ id: a.id, title: "Título novo" })]);
    });

    it("Editar com título vazio dá o mesmo aviso e nada muda", () => {
      const a = add("short", "Fica", "2027-01-15");

      expect(validationFields(() => p.pdi.actions.update(a.id, { title: "" }))?.title).toBe(
        "Escreva um título para a Ação.",
      );
      expect(block("short").actions).toEqual([expect.objectContaining({ id: a.id, title: "Fica" })]);
    });

    it("Risco 3 · Quando apago, então a Ação sai do bloco e da conta da barra, mas a linha só ganha deleted_at", () => {
      const done = add("short", "Feita", "2027-01-01");
      const gone = add("short", "Vai sair", "2027-01-02");
      p.pdi.actions.update(done.id, { status: "done" });
      expect(block("short").progress).toBe(0.5);

      expect(p.pdi.actions.remove(gone.id)).toBe(true);

      expect(block("short").actions.map((a) => a.id)).toEqual([done.id]);
      expect(block("short").progress).toBe(1);
      expect(rawAction(gone.id)).toMatchObject({ title: "Vai sair", deleted_at: expect.any(String) });
    });

    it("Editar ou apagar uma Ação apagada ou inexistente devolve null / false", () => {
      const a = add("short", "Apagada", "2027-01-01");
      p.pdi.actions.remove(a.id);

      expect(p.pdi.actions.update(a.id, { title: "Volta?" })).toBeNull();
      expect(p.pdi.actions.remove(a.id)).toBe(false);
      expect(p.pdi.actions.update(9999, { title: "Não existe" })).toBeNull();
      expect(p.pdi.actions.remove(9999)).toBe(false);
    });
  });

  describe("Critério 7 e Risco 4 · atrasada", () => {
    it("Prazo vencido e não Feita é atrasada; vence hoje não é; Feita nunca é", () => {
      const yesterday = add("short", "Venceu ontem", "2026-12-08");
      const today = add("short", "Vence hoje", "2026-12-09");
      const doneLate = add("short", "Feita com atraso", "2026-12-01");
      const doingLate = add("short", "Em andamento atrasada", "2026-11-30");
      p.pdi.actions.update(doneLate.id, { status: "done" });
      p.pdi.actions.update(doingLate.id, { status: "doing" });

      const overdue = Object.fromEntries(block("short").actions.map((a) => [a.id, a.overdue]));

      expect(overdue).toEqual({
        [yesterday.id]: true,
        [today.id]: false,
        [doneLate.id]: false,
        [doingLate.id]: true,
      });
    });
  });
});

// sha256 do 0001-delivery.sql da main (LF), calculado no Momento 1 (docs/specs/tests/102.md).
const ORIGINAL_0001_SHA256 = "6225f36d23cf3460ad716c407ff99156b76caff4c384b78503a31d81180583b2";
