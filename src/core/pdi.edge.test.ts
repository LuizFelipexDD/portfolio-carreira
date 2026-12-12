// Ticket 102 · Bordas do Fullstack: regras de abertura do ADR 0007 e limites de validação do PDI.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LATEST_SCHEMA_VERSION } from "../testing/old-database.ts";
import { createV1Database, inspect } from "../testing/v1-database.ts";
import {
  isValidationError,
  MigrationBackupError,
  openPortfolio,
  openPortfolioForServer,
  SchemaBehindError,
} from "./index.ts";

let root: string;
let dataDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-102-edge-"));
  dataDir = join(root, "data");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const fieldsOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (isValidationError(error)) return error.fields;
    throw error;
  }
  return undefined;
};

describe("102 · Bordas da abertura (ADR 0007)", () => {
  it("Quem não pode migrar recusa um banco v1 com SchemaBehindError e o banco fica igual", () => {
    const file = createV1Database(dataDir);
    const before = inspect(file);

    expect(() => openPortfolio({ dataDir, migration: "new-database-only" })).toThrow(SchemaBehindError);
    expect(inspect(file)).toEqual(before);
  });

  it("Banco novo (versão 0) migra mesmo em quem não pode migrar banco com dados", () => {
    const p = openPortfolio({ dataDir, migration: "new-database-only" });
    p.close();

    expect(inspect(join(dataDir, "portfolio.db")).userVersion).toBe(LATEST_SCHEMA_VERSION); // versão mais nova
  });

  it("Banco mais novo que o código abre normalmente e não muda de versão", () => {
    openPortfolio({ dataDir }).close();
    const db = new Database(join(dataDir, "portfolio.db"));
    db.pragma("user_version = 99");
    db.close();

    const p = openPortfolio({ dataDir, migration: "new-database-only" });
    expect(p.pdi.get().blocks).toHaveLength(3);
    p.close();
    expect(inspect(join(dataDir, "portfolio.db")).userVersion).toBe(99);
  });

  it("A abertura do servidor sem pasta de backups não migra um banco v1", async () => {
    const file = createV1Database(dataDir);
    const before = inspect(file);

    await expect(openPortfolioForServer({ dataDir, now: new Date() })).rejects.toBeInstanceOf(MigrationBackupError);
    expect(inspect(file)).toEqual(before);
  });

  it("A abertura do servidor num banco novo migra sem cópia antes", async () => {
    const { portfolio, preMigrationBackup } = await openPortfolioForServer({
      dataDir,
      backupDir: join(root, "backups"),
      now: new Date(),
    });
    portfolio.close();

    expect(preMigrationBackup).toBeNull();
    expect(inspect(join(dataDir, "portfolio.db")).userVersion).toBe(LATEST_SCHEMA_VERSION); // versão mais nova
  });
});

describe("102 · Bordas da validação do PDI", () => {
  let p: ReturnType<typeof openPortfolio>;
  beforeEach(() => {
    p = openPortfolio({ dataDir });
  });
  afterEach(() => p.close());

  // 302: a Ação nasce num Objetivo; cria um por prazo quando ainda não há.
  const goalOf = (term: "short" | "medium" | "long") =>
    p.pdi.get().blocks.find((b) => b.term === term)?.goals[0]?.id ??
    p.pdi.goals.create({ term, text: `Objetivo de teste (${term})` }).id;

  it("Objetivo com mais de 500 caracteres é recusado e o anterior fica", () => {
    const g = p.pdi.goals.create({ term: "long", text: "Ser referência" }); // 302: Objetivo no lugar de setGoal

    expect(fieldsOf(() => p.pdi.goals.update(g.id, { text: "a".repeat(501) }))?.text).toBe(
      "O Objetivo pode ter até 500 caracteres.", // 302: texto novo decidido pelo PM
    );
    expect(p.pdi.get().blocks[2]?.goals[0]?.text).toBe("Ser referência");
  });

  it("Bloco inexistente no objetivo é recusado", () => {
    expect(fieldsOf(() => p.pdi.goals.create({ term: "xl", text: "Nada" }))?.term).toBeDefined();
  });

  it("Situação desconhecida e prazo vazio na edição são recusados e nada muda", () => {
    const a = p.pdi.actions.create({ goalId: goalOf("short"), title: "Ler", dueDate: "2027-01-15" });

    expect(fieldsOf(() => p.pdi.actions.update(a.id, { status: "pronta" }))?.status).toBeDefined();
    expect(fieldsOf(() => p.pdi.actions.update(a.id, { dueDate: null }))?.dueDate).toBe("Escolha o prazo.");
    expect(p.pdi.get().blocks[0]?.goals[0]?.actions).toEqual([
      expect.objectContaining({ id: a.id, status: "todo", dueDate: "2027-01-15" }),
    ]);
  });

  it("Título com mais de 200 caracteres é recusado", () => {
    expect(
      fieldsOf(() => p.pdi.actions.create({ goalId: goalOf("short"), title: "a".repeat(201), dueDate: "2027-01-15" }))
        ?.title,
    ).toBe("Use no máximo 200 caracteres no título.");
  });

  it("Objetivo que não é texto recebe mensagem em português", () => {
    // 302: o campo agora se chama text e a mensagem é a do Objetivo vazio/inválido.
    expect(fieldsOf(() => p.pdi.goals.create({ term: "short", text: 42 }))?.text).toBe(
      "Escreva o Objetivo: ele não pode ficar vazio.",
    );
  });

  it("O bloco traz done e total prontos; o bloco vazio não traz", () => {
    const a = p.pdi.actions.create({ goalId: goalOf("medium"), title: "Curso", dueDate: "2027-01-15" });
    p.pdi.actions.create({ goalId: goalOf("medium"), title: "Mentoria", dueDate: "2027-02-15" });
    p.pdi.actions.update(a.id, { status: "done" });

    const [short, medium] = p.pdi.get().blocks;
    expect(medium).toMatchObject({ done: 1, total: 2, progress: 0.5 });
    expect(short).not.toHaveProperty("done");
    expect(short).not.toHaveProperty("total");
  });
});
