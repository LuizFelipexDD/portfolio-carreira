// Ticket 404 · Bordas do Tester pela costura MCP (InMemoryTransport) e pelo processo MCP real (stdio, banco novo
// em pasta temporária): limites exatos do corte, item gigante, lista vazia, restaurar, Entrega ligada apagada,
// PDI com vários Objetivos e Ação atrasada, Objetivo vazio, acento e aspas, year em Curso/PDI e nada grava.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio, type Portfolio } from "../core/index.ts";
import { createMcpServer, KIND_INVALID, MAX_CHARS, MAX_ITEMS, YEAR_NOT_ALLOWED } from "./server.ts";

let dataDir: string;
let portfolio: Portfolio;
let client: Client;
const toClose: Array<() => Promise<unknown> | unknown> = [];

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-404-tester-"));
  portfolio = openPortfolio({ dataDir });
  toClose.push(() => portfolio.close());
  const server = createMcpServer({ portfolio });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  toClose.push(() => server.close());
  client = new Client({ name: "tester-404", version: "0.0.0" });
  await client.connect(ct);
  toClose.push(() => client.close());
});
afterEach(async () => {
  for (const close of toClose.splice(0).reverse()) await close();
  rmSync(dataDir, { recursive: true, force: true });
});

type Result = { isError: boolean; text: string; data: Record<string, unknown> };
async function call(args: Record<string, unknown>, c: Client = client): Promise<Result> {
  const r = await c.callTool({ name: "list_items", arguments: args });
  const text = ((r.content ?? []) as Array<{ type: string; text?: string }>).map((x) => x.text ?? "").join("\n");
  return { isError: r.isError === true, text, data: (r.structuredContent ?? {}) as Record<string, unknown> };
}
const items = (r: Result) => r.data.items as Record<string, unknown>[];
const day = (n: number) =>
  `2026-${String(1 + Math.floor(n / 28)).padStart(2, "0")}-${String(1 + (n % 28)).padStart(2, "0")}`;

describe("404 · Tester", () => {
  it("lista vazia nos 4 tipos de lista: texto em português, 0 itens, sem corte", async () => {
    for (const kind of ["delivery", "feedback", "course", "outcome"]) {
      const r = await call({ kind });
      expect(r.isError).toBe(false);
      expect(r.text).toMatch(/^Nenhum/);
      expect(r.data).toMatchObject({ items: [], total: 0, truncated: false });
    }
    expect((await call({ kind: "pdi" })).text).toContain("Nenhum Objetivo.");
  });

  it("corte exato: 100 Feedbacks não cortam; 101 cortam em 100 com total e a frase final", async () => {
    for (let i = 0; i < MAX_ITEMS; i++) portfolio.feedbacks.create({ date: day(i), said: `F${i}` });
    const r100 = await call({ kind: "feedback" });
    expect(items(r100)).toHaveLength(100);
    expect(r100.data).toMatchObject({ total: 100, truncated: false });
    expect(r100.text).not.toContain("Mostrando");
    portfolio.feedbacks.create({ date: "2026-12-31", said: "o mais novo" });
    const r101 = await call({ kind: "feedback" });
    expect(items(r101)).toHaveLength(100);
    expect(r101.data).toMatchObject({ total: 101, truncated: true });
    expect(items(r101)[0]?.said).toBe("o mais novo");
    expect(r101.text.trim().endsWith("Mostrando 100 de 101, do mais recente. Use 'year' para ver um ano.")).toBe(true);
  });

  it("corte por caracteres: texto ≤ 30.000, itens inteiros, e um item gigante sozinho não quebra", async () => {
    for (let i = 0; i < 10; i++) portfolio.feedbacks.create({ date: day(i), said: `${i}`.repeat(5000) });
    const r = await call({ kind: "feedback" });
    expect(r.text.length).toBeLessThanOrEqual(MAX_CHARS);
    expect(r.data.truncated).toBe(true);
    expect(r.data.total).toBe(10);
    for (const it of items(r)) expect((it.said as string).length).toBe(5000);
    expect(r.text).toContain(`Mostrando ${items(r).length} de 10`);

    // Item maior que o limite (só por SQL: o core limita a 5.000): não entra pela metade.
    const db = new Database(join(dataDir, "portfolio.db"));
    db.prepare("UPDATE feedback SET said = ? WHERE id = (SELECT max(id) FROM feedback)").run("x".repeat(40_000));
    db.close();
    const g = await call({ kind: "feedback" });
    expect(g.isError).toBe(false);
    expect(g.text.length).toBeLessThanOrEqual(MAX_CHARS);
    expect(g.text).not.toContain("x".repeat(100));
    expect(g.data.truncated).toBe(true);
  });

  it("Lixeira e restaurar; Entrega ligada apagada some do Resultado e volta ao restaurar", async () => {
    const d1 = portfolio.deliveries.create({ date: "2026-02-01", title: "Fica" });
    const d2 = portfolio.deliveries.create({ date: "2026-02-02", title: "Vai pra Lixeira" });
    portfolio.outcomes.create({ date: "2026-02-03", description: "R", deliveryIds: [d1.id, d2.id] });
    const f = portfolio.feedbacks.create({ date: "2026-02-04", said: "apagado" });
    portfolio.deliveries.remove(d2.id);
    portfolio.feedbacks.remove(f.id);
    const out = items(await call({ kind: "outcome" }))[0]?.deliveries as { title: string }[];
    expect(out.map((d) => d.title)).toEqual(["Fica"]);
    expect(items(await call({ kind: "feedback" }))).toHaveLength(0);
    expect((await call({ kind: "delivery" })).text).not.toContain("Vai pra Lixeira");
    portfolio.trash.restore("delivery", d2.id);
    portfolio.trash.restore("feedback", f.id);
    const back = items(await call({ kind: "outcome" }))[0]?.deliveries as { title: string }[];
    expect(back.map((d) => d.title).sort()).toEqual(["Fica", "Vai pra Lixeira"]);
    expect(items(await call({ kind: "feedback" }))).toHaveLength(1);
  });

  it("Cursos: em andamento primeiro, depois conclusão do mais recente; acento e aspas intactos", async () => {
    portfolio.courses.create({ name: "Antigo", status: "completed", completedOn: "2024-01-01" });
    portfolio.courses.create({ name: 'Ação "rápida" — ç', status: "in_progress" });
    portfolio.courses.create({ name: "Novo", status: "completed", completedOn: "2026-05-05" });
    const r = await call({ kind: "course" });
    expect(items(r).map((c) => c.name)).toEqual(['Ação "rápida" — ç', "Novo", "Antigo"]);
    expect(r.text).toContain('Ação "rápida" — ç');
    expect(r.text).toContain("Em andamento");
    expect(r.text).toContain("Concluído em 2026-05-05");
  });

  it("PDI: vários Objetivos por prazo, Ação atrasada marcada, Objetivo vazio vira 'Sem objetivo definido'", async () => {
    const a = portfolio.pdi.goals.create({ term: "short", text: "Primeiro" });
    const b = portfolio.pdi.goals.create({ term: "short", text: "Segundo" });
    portfolio.pdi.goals.create({ term: "long", text: "Longe" });
    portfolio.pdi.actions.create({ goalId: a.id, title: "Atrasada", dueDate: "2000-01-01" });
    portfolio.pdi.actions.create({ goalId: b.id, title: "No prazo", dueDate: "2999-01-01" });
    const db = new Database(join(dataDir, "portfolio.db"));
    db.prepare("UPDATE pdi_goal SET text = '' WHERE id = ?").run(b.id);
    db.close();
    const r = await call({ kind: "pdi" });
    const blocks = r.data.blocks as { term: string; goals: { text: string; actions: { overdue: boolean }[] }[] }[];
    expect(blocks.map((x) => x.term)).toEqual(["short", "medium", "long"]);
    expect(blocks[0]?.goals.map((g) => g.text)).toEqual(["Primeiro", "Sem objetivo definido"]);
    expect(blocks[0]?.goals[0]?.actions[0]?.overdue).toBe(true);
    expect(blocks[0]?.goals[1]?.actions[0]?.overdue).toBe(false);
    expect(r.text).toMatch(/Atrasada · prazo 2000-01-01 · .* · ATRASADA/);
    expect(r.text).not.toMatch(/No prazo.*ATRASADA/);
    expect(r.text.indexOf("Curto prazo")).toBeLessThan(r.text.indexOf("Longo prazo"));
  });

  it("erros em português: tipo inválido, kind ausente, year em Curso e em PDI", async () => {
    for (const args of [{ kind: "xyz" }, { kind: "" }, {}]) {
      const r = await call(args);
      expect(r.isError).toBe(true);
      expect(r.text).toContain(KIND_INVALID);
    }
    for (const kind of ["course", "pdi"]) {
      const r = await call({ kind, year: 2026 });
      expect(r.isError).toBe(true);
      expect(r.text).toContain(YEAR_NOT_ALLOWED);
    }
  });

  it("processo MCP real (stdio, banco novo em pasta temporária): só list_items e nada muda no banco", async () => {
    portfolio.deliveries.create({ date: "2026-03-01", title: "Real" });
    portfolio.feedbacks.create({ date: "2026-03-02", said: "olá" });
    const g = portfolio.pdi.goals.create({ term: "medium", text: "M" });
    portfolio.pdi.actions.create({ goalId: g.id, title: "A", dueDate: "2999-01-01" });
    const counts = () => {
      const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[];
      const out = Object.fromEntries(
        tables.map((t) => [t.name, db.prepare(`SELECT count(*) AS n FROM "${t.name}"`).get()]),
      );
      const changes = db.pragma("data_version");
      db.close();
      return { out, changes: changes !== undefined };
    };
    const before = counts();

    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ["--experimental-strip-types", resolve("src/mcp/main.ts")],
      env: { ...process.env, DATA_DIR: dataDir } as Record<string, string>,
      stderr: "pipe",
    });
    const real = new Client({ name: "tester-404-stdio", version: "0.0.0" });
    await real.connect(transport);
    try {
      const { tools } = await real.listTools();
      expect(tools.map((t) => t.name)).toEqual([
        "list_items",
        "create_item",
        "update_item",
        "delete_item",
        "restore_item",
      ]); // 604a: + 4 de gravar
      for (const kind of ["delivery", "feedback", "course", "outcome", "pdi"]) {
        const r = await call({ kind }, real);
        expect(r.isError).toBe(false);
      }
      expect((await call({ kind: "feedback" }, real)).text).toContain("olá");
    } finally {
      await real.close();
    }
    expect(counts()).toEqual(before);
  }, 30_000);
});
