// Ticket 701 · Costura do core: título do Feedback e Feedbacks recentes do Painel (escritos ANTES do código).
// Contrato assumido: portfolio.feedbacks aceita/devolve `title` (string aparada ou null); o Painel devolve em
// dashboard(ano).recentFeedbacks os campos `title` e `context` de cada Feedback. Dados só em pasta temporária (.tmp/).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isValidationError, openPortfolio, type Portfolio } from "./index.ts";

type Row = Record<string, unknown> & { id: number };
type Feedbacks = {
  create(input: unknown): Row;
  update(id: number, input: unknown): Row | null;
  list(): Row[];
};
let dataDir: string;
let p: Portfolio;
const fb = () => p.feedbacks as unknown as Feedbacks;
const base = { date: "2026-11-03", said: "Ótima condução" };

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-701-core-"));
  p = openPortfolio({ dataDir, migration: "apply" });
});
afterEach(() => {
  p.close();
  rmSync(dataDir, { recursive: true, force: true });
});

function fieldsOf(fn: () => unknown): Record<string, string> {
  try {
    fn();
  } catch (error) {
    if (isValidationError(error)) return error.fields as Record<string, string>;
    throw error;
  }
  throw new Error("esperava ValidationError");
}

describe("701 · Título do Feedback (core)", () => {
  it("Critério 3 · Cria com título e a leitura devolve o título", () => {
    const f = fb().create({ ...base, title: "Retro do trimestre" });
    expect(f.title).toBe("Retro do trimestre");
    expect(fb().list()[0]?.title).toBe("Retro do trimestre");
  });

  it("Critério 2 · Sem título, o Feedback devolve title null (nada inventado)", () => {
    expect(fb().create(base).title).toBeNull();
  });

  it("Regra título · É aparado, e só espaços ou texto vazio viram NULL", () => {
    expect(fb().create({ ...base, title: "  Boa entrega  " }).title).toBe("Boa entrega");
    expect(fb().create({ ...base, title: "   " }).title).toBeNull();
    expect(fb().create({ ...base, title: "" }).title).toBeNull();
    expect(fb().create({ ...base, title: null }).title).toBeNull();
  });

  it("Regra título · 120 letras visíveis passam (emoji e acento contam 1); 121 são recusadas em português e nada é gravado", () => {
    const ok = "é😀".repeat(60);
    expect(fb().create({ ...base, title: ok }).title).toBe(ok);
    const before = fb().list().length;
    const fields = fieldsOf(() => fb().create({ ...base, title: `${ok}x` }));
    expect(fields.title).toMatch(/120/);
    expect(fields.title).toMatch(/[Uu]se|título|Título/);
    expect(fields.title).not.toMatch(/too|expected|invalid/i);
    expect(fb().list()).toHaveLength(before);
  });

  it("Regra título · Na edição, `null` apaga o título; texto novo troca; as 121 letras são recusadas e o Feedback fica como estava", () => {
    const f = fb().create({ ...base, title: "Antes" });
    expect(fb().update(f.id, { ...base, title: "Depois" })?.title).toBe("Depois");
    expect(fieldsOf(() => fb().update(f.id, { ...base, title: "x".repeat(121) }))).toHaveProperty("title");
    expect(
      fb()
        .list()
        .find((x) => x.id === f.id)?.title,
    ).toBe("Depois");
    expect(fb().update(f.id, { ...base, title: null })?.title).toBeNull();
    expect(
      fb()
        .list()
        .find((x) => x.id === f.id)?.title,
    ).toBeNull();
  });

  it("Regra título · Editar sem mandar `title` mantém o título gravado", () => {
    const f = fb().create({ ...base, title: "Fica" });
    expect(fb().update(f.id, { ...base, said: "Outro texto" })?.title).toBe("Fica");
  });
});

describe("701 · Feedbacks recentes do Painel (core)", () => {
  it("Critério 4 · Cada Feedback recente traz title e context; os antigos vêm com title null", () => {
    fb().create({ date: "2026-10-01", said: "Antigo", type: "improvement" });
    fb().create({ date: "2026-11-10", said: "Com título", title: "Apresentação", context: "one_on_one", giver: "Ana" });
    const recent = p.dashboard(2026).recentFeedbacks as unknown as Row[];
    expect(recent.map((r) => r.said)).toEqual(["Com título", "Antigo"]);
    expect(recent[0]).toMatchObject({ title: "Apresentação", context: "one_on_one", giver: "Ana", type: "praise" });
    expect(recent[1]).toMatchObject({ title: null, context: null, type: "improvement" });
  });

  it("Critério 4 · Editar o título muda também o Painel, e apagar volta a null", () => {
    const f = fb().create({ ...base, title: "Primeiro" });
    fb().update(f.id, { ...base, title: "Segundo" });
    expect((p.dashboard(2026).recentFeedbacks as unknown as Row[])[0]?.title).toBe("Segundo");
    fb().update(f.id, { ...base, title: null });
    expect((p.dashboard(2026).recentFeedbacks as unknown as Row[])[0]?.title).toBeNull();
  });
});
