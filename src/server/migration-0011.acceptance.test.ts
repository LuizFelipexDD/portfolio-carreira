// Ticket 702 · Migração 0011-delivery-result.sql e fusão dos Resultados nas Entregas, sobre um banco da versão 6 (M5).
// Escrita ANTES do código (ADR 0007 e 0011). Banco montado com as migrações 0001 a 0006 e os 7 casos do ticket:
// Resultado ligado a 1 Entrega; 2 Resultados na mesma Entrega com datas fora de ordem; 1 Resultado em 2 Entregas;
// Resultado sem Entrega; Resultado ligado a Entrega na Lixeira; Resultado na Lixeira; textos de 5000 letras com emoji.
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { inspectDatabase } from "../testing/old-database.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { createV6WithOutcomes, LONG_METRIC, LONG_TEXT, V6 } from "../testing/v6-outcomes.ts";
import { buildApp } from "./app.ts";

setSlowIoTimeout();

const MIGRATIONS_DIR = fileURLToPath(new URL("../core/migrations/", import.meta.url));
const PORT = 3702;
const NOW = new Date(2026, 11, 12, 15, 0, 0); // pasta 2026-12-12_150000
const files = () =>
  readdirSync(MIGRATIONS_DIR)
    .filter((n) => /^\d{4}-.*\.sql$/.test(n))
    .sort();
let root: string;
let dataDir: string;
let backupDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-702-migration-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

const open = async (now = NOW) => (await buildApp({ dataDir, port: PORT, backupDir, now: () => now })).close();
type Row = Record<string, unknown>;
function rows(sql: string): Row[] {
  const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
  try {
    return db.prepare(sql).all() as Row[];
  } finally {
    db.close();
  }
}
const delivery = (id: number) => rows(`SELECT * FROM delivery WHERE id = ${id}`)[0] as Row;
const outcome = (id: number) => rows(`SELECT * FROM outcome WHERE id = ${id}`)[0] as Row;

describe("702 · Migração 0011 e fusão dos Resultados sobre um banco da versão 6", () => {
  it("Regra 1 · O arquivo 0011-delivery-result.sql só tem ADD COLUMN: sem DROP, DELETE, RENAME, INSERT ou recriar tabela", () => {
    expect(files()).toContain("0011-delivery-result.sql");
    const sql = readFileSync(join(MIGRATIONS_DIR, "0011-delivery-result.sql"), "utf8").replace(/--.*$/gm, "");
    expect(sql).not.toMatch(/\b(DROP|RENAME)\b|\bDELETE\b|\bINSERT\b|\bUPDATE\b|\bCREATE\s+TABLE\b/i);
    const adds = [...sql.matchAll(/ALTER\s+TABLE\s+(\w+)\s+ADD\s+COLUMN\s+(\w+)\s+TEXT\s*;/gi)].map(
      (m) => `${m[1]}.${m[2]}`,
    );
    expect(adds.sort()).toEqual(["delivery.result", "delivery.result_metric", "outcome.merged_at"]);
    expect(sql).not.toMatch(/NOT\s+NULL|DEFAULT/i);
  });

  it("Critério 3 · Banco 6 direto para a última: cópia com schemaVersion 6, um arquivo por versão e nenhuma linha de outcome some", async () => {
    const dbFile = createV6WithOutcomes(dataDir);
    const before = inspectDatabase(dbFile);
    expect(before.userVersion).toBe(6);
    await open();
    const after = inspectDatabase(dbFile);
    expect(after.userVersion).toBe(files().length);
    expect(after.userVersion).toBeGreaterThanOrEqual(11);
    // As tabelas antigas ficam (volta ao M5 possível) com as mesmas linhas, só ganham merged_at.
    expect(after.tables).toEqual(expect.arrayContaining(["outcome", "outcome_delivery"]));
    expect(after.rows.outcome).toHaveLength(V6.outcomes.length);
    expect(after.rows.outcome_delivery).toEqual(before.rows.outcome_delivery);
    for (const row of after.rows.outcome as Row[]) {
      const { merged_at: _m, ...rest } = row;
      expect(before.rows.outcome).toContainEqual(rest);
    }
    const copies = readdirSync(backupDir);
    expect(copies).toEqual(["2026-12-12_150000"]);
    const copy = join(backupDir, copies[0] as string);
    expect(JSON.parse(readFileSync(join(copy, "manifest.json"), "utf8")).schemaVersion).toBe(6);
    const inCopy = inspectDatabase(join(copy, "portfolio.db"));
    expect(inCopy.userVersion).toBe(6);
    for (const [table, list] of Object.entries(before.rows)) expect(inCopy.rows[table], table).toEqual(list);
  });

  it("Caso 1 e 2 · Resultado ligado a 1 Entrega entra nela; dois na mesma Entrega entram do mais antigo ao mais novo, um por linha", async () => {
    createV6WithOutcomes(dataDir);
    await open();
    // Entrega A: Resultado 1 (2026-04-01) e Resultado 4 (2026-06-01).
    expect(delivery(1)).toMatchObject({
      result: "Cortou o tempo de deploy\nReaproveitado nas duas",
      result_metric: "-40%\nR$ 5 mil",
    });
    // Entrega B: Resultado 3 (04-02) antes do 2 (05-02), embora o id 2 seja menor; métrica NULL pulada.
    expect(delivery(2)).toMatchObject({
      result: "Primeiro resultado\nSegundo resultado",
      result_metric: "10 clientes",
    });
  });

  it("Caso 3 · Resultado ligado a 2 Entregas entra nas duas", async () => {
    createV6WithOutcomes(dataDir);
    await open();
    expect(delivery(3)).toMatchObject({ result: "Reaproveitado nas duas", result_metric: "R$ 5 mil" });
    expect(String(delivery(1).result)).toContain("Reaproveitado nas duas");
  });

  it("Caso 5 · Resultado ligado a uma Entrega na Lixeira entra nela, e ela continua na Lixeira", async () => {
    createV6WithOutcomes(dataDir);
    await open();
    expect(delivery(4)).toMatchObject({
      result: "Entrou numa Entrega da Lixeira",
      result_metric: "3 dias",
      deleted_at: "2026-11-30T12:00:00.000Z",
    });
  });

  it("Caso 6 · Resultado na Lixeira não é fundido: a Entrega fica sem o texto e o Resultado sem merged_at", async () => {
    createV6WithOutcomes(dataDir);
    await open();
    expect(String(delivery(1).result)).not.toContain("Resultado na Lixeira");
    expect(String(delivery(1).result_metric)).not.toContain("7 bugs");
    expect(outcome(7)).toMatchObject({ deleted_at: "2026-11-30T12:00:00.000Z", merged_at: null });
    expect(rows("SELECT id FROM delivery").length).toBe(V6.deliveries.length + 2); // só os 2 órfãos viram Entrega
  });

  it("Caso 4 · Resultado sem Entrega vira Entrega com a data e os carimbos dele, título da 1ª linha e a descrição inteira em result", async () => {
    createV6WithOutcomes(dataDir);
    await open();
    const created = rows("SELECT * FROM delivery WHERE id > 4 ORDER BY id");
    expect(created).toHaveLength(2);
    expect(created[0]).toMatchObject({
      date: "2026-08-01",
      title: "Sem entrega",
      result: "Sem entrega\nsegunda linha",
      result_metric: "99%",
      created_at: "2026-10-06T12:00:00.000Z",
      updated_at: "2026-10-16T12:00:00.000Z",
      deleted_at: null,
    });
  });

  it("Caso 7 · Textos de 5000 letras com emoji e acento entram inteiros, sem corte; o título corta no último espaço com …", async () => {
    createV6WithOutcomes(dataDir);
    await open();
    const long = rows("SELECT * FROM delivery WHERE id > 4 ORDER BY id")[1] as Row;
    expect(long.result).toBe(LONG_TEXT);
    expect(long.result_metric).toBe(LONG_METRIC);
    expect(long.date).toBe("2026-09-15");
    const title = String(long.title);
    expect(title.endsWith("…")).toBe(true);
    const cut = title.slice(0, -1);
    expect(Array.from(cut).length).toBeLessThanOrEqual(100);
    expect(LONG_TEXT.startsWith(cut)).toBe(true);
    expect(LONG_TEXT.charAt(cut.length)).toBe(" "); // cortou num espaço, não no meio de uma palavra
  });

  it("Critério 3 · Todo Resultado fundido ganha merged_at com o instante da abertura; o da Lixeira não", async () => {
    createV6WithOutcomes(dataDir);
    await open();
    for (const o of V6.outcomes) {
      expect(outcome(o.id).merged_at, `outcome ${o.id}`).toBe(o.id === 7 ? null : NOW.toISOString());
    }
  });

  it("Regra 3 · Abrir de novo (sem Resultado novo) não duplica nada: as linhas ficam iguais e a cópia da partida é do banco já migrado", async () => {
    const dbFile = createV6WithOutcomes(dataDir);
    await open();
    const first = inspectDatabase(dbFile);
    expect(delivery(2).result, "a primeira abertura tem de ter fundido").toBe("Primeiro resultado\nSegundo resultado");
    await open(new Date(2026, 11, 12, 15, 5, 0));
    expect(inspectDatabase(dbFile).rows).toEqual(first.rows);
    const copies = readdirSync(backupDir);
    expect(copies).toEqual(["2026-12-12_150000", "2026-12-12_150500"]);
    const second = join(backupDir, copies[1] as string, "manifest.json");
    expect(JSON.parse(readFileSync(second, "utf8")).schemaVersion).toBe(files().length);
  });

  it("Regra 7 · Se a cópia antes da migração falha, o servidor não abre e o banco 6 fica como estava", async () => {
    const dbFile = createV6WithOutcomes(dataDir);
    const before = inspectDatabase(dbFile);
    const blocked = join(root, "um-arquivo");
    writeFileSync(blocked, "não é pasta");
    const attempt = await buildApp({ dataDir, port: PORT, backupDir: blocked, now: () => NOW }).then(
      (app) => ({ app }),
      (error: unknown) => ({ error }),
    );
    if ("app" in attempt) await attempt.app.close();
    expect("error" in attempt, "o servidor devia recusar abrir sem a cópia").toBe(true);
    expect(inspectDatabase(dbFile)).toEqual(before);
  });

  it("Critério 7 · Restaurar uma cópia do banco 6 não migra; abrir pelo servidor migra e funde com o mesmo resultado do 1º teste", async () => {
    createV6WithOutcomes(dataDir);
    const portfolioFile = join(dataDir, "portfolio.db");
    const savedCopy = join(root, "copia-antiga.db");
    cpSync(portfolioFile, savedCopy);
    await open();
    const expected = rows("SELECT id, date, title, result, result_metric, deleted_at FROM delivery ORDER BY id");
    // "Restaurar": o arquivo antigo volta ao lugar (sem -wal/-shm) e continua na versão 6.
    for (const suffix of ["-wal", "-shm"]) rmSync(`${portfolioFile}${suffix}`, { force: true });
    cpSync(savedCopy, portfolioFile);
    expect(inspectDatabase(portfolioFile).userVersion).toBe(6);
    await open(new Date(2026, 11, 12, 16, 0, 0));
    expect(rows("SELECT id, date, title, result, result_metric, deleted_at FROM delivery ORDER BY id")).toEqual(
      expected,
    );
    expect(readdirSync(backupDir)).toHaveLength(2);
  });
  it("Volta ao M5: com o banco já na última versão e um Resultado novo sem merged_at, a abertura faz UMA cópia, funde uma vez e não duplica o que já foi fundido", async () => {
    const dbFile = createV6WithOutcomes(dataDir);
    await open();
    const merged = rows("SELECT id, title, result FROM delivery ORDER BY id");
    // A imagem do M5 grava um Resultado novo (ela não conhece merged_at) e o banco volta para o M7 na mesma versão.
    const db = new Database(dbFile);
    try {
      db.prepare(
        "INSERT INTO outcome (date, description, metric, created_at, updated_at) VALUES ('2026-12-05', 'Criado no M5', '8 ms', '2026-12-05T10:00:00.000Z', '2026-12-05T10:00:00.000Z')",
      ).run();
    } finally {
      db.close();
    }
    const before = readdirSync(backupDir).length;
    await open(new Date(2026, 11, 13, 9, 0, 0));
    const copies = readdirSync(backupDir);
    expect(copies).toHaveLength(before + 1); // uma cópia só (a de antes da fusão vale como a da partida)
    const manifest = join(backupDir, "2026-12-13_090000", "manifest.json");
    expect(JSON.parse(readFileSync(manifest, "utf8")).schemaVersion).toBe(files().length);
    const now = rows("SELECT id, title, result FROM delivery ORDER BY id");
    expect(now.slice(0, merged.length)).toEqual(merged); // nada do que já estava fundido mudou
    expect(now).toHaveLength(merged.length + 1);
    expect(now.at(-1)).toMatchObject({ title: "Criado no M5", result: "Criado no M5" });
    await open(new Date(2026, 11, 13, 9, 30, 0)); // e voltar de novo não duplica
    expect(rows("SELECT id FROM delivery")).toHaveLength(merged.length + 1);
  });

  it("Regra 4 · Se a fusão falha no meio (erro injetado no 2º Resultado novo), o servidor não abre, o banco fica como estava e a próxima abertura termina", async () => {
    const dbFile = createV6WithOutcomes(dataDir);
    await open();
    const db = new Database(dbFile);
    try {
      const insert = db.prepare(
        "INSERT INTO outcome (id, date, description, created_at, updated_at) VALUES (?, '2026-12-05', ?, '2026-12-05T10:00:00.000Z', '2026-12-05T10:00:00.000Z')",
      );
      insert.run(20, "Novo A");
      insert.run(21, "Novo B");
      db.exec(
        "CREATE TRIGGER falha_injetada BEFORE UPDATE OF merged_at ON outcome WHEN NEW.id = 21 BEGIN SELECT RAISE(ABORT, 'falha injetada'); END",
      );
    } finally {
      db.close();
    }
    const before = inspectDatabase(dbFile);
    const attempt = await buildApp({
      dataDir,
      port: PORT,
      backupDir,
      now: () => new Date(2026, 11, 13, 10, 0, 0),
    }).then(
      (app) => ({ app }),
      (error: unknown) => ({ error }),
    );
    if ("app" in attempt) await attempt.app.close();
    expect("error" in attempt, "o servidor devia sair com a fusão quebrada").toBe(true);
    expect(inspectDatabase(dbFile).rows).toEqual(before.rows); // nenhuma Entrega nova, nenhum merged_at
    const fix = new Database(dbFile);
    try {
      fix.exec("DROP TRIGGER falha_injetada");
    } finally {
      fix.close();
    }
    await open(new Date(2026, 11, 13, 10, 5, 0));
    expect(rows("SELECT title FROM delivery WHERE title IN ('Novo A', 'Novo B') ORDER BY title")).toHaveLength(2);
    expect(rows("SELECT id FROM outcome WHERE merged_at IS NULL").map((r) => r.id)).toEqual([7]);
  });

  it("Numeração · Os arquivos de migração seguem de 0001 até a última sem buraco, e 0010 e 0011 existem", () => {
    const names = files();
    names.forEach((name, index) => {
      expect(name.slice(0, 4), name).toBe(String(index + 1).padStart(4, "0"));
    });
    expect(names.length).toBeGreaterThanOrEqual(11);
  });
});
