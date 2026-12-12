// Ticket 404 · A IA lê Feedbacks, Cursos, Resultados e o PDI pelo list_items (só leitura).
// Costura MCP: Vitest + InMemoryTransport + Client do SDK; dados pelo core numa pasta temporária.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio, type Portfolio } from "../core/index.ts";
import { createMcpServer, KIND_INVALID, YEAR_NOT_ALLOWED } from "./server.ts";

let dataDir: string;
let portfolio: Portfolio;
let client: Client;
const toClose: Array<() => Promise<unknown> | unknown> = [];

async function connect(p: Portfolio) {
  const server = createMcpServer({ portfolio: p });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  toClose.push(() => server.close());
  const c = new Client({ name: "fullstack-404", version: "0.0.0" });
  await c.connect(clientTransport);
  toClose.push(() => c.close());
  return c;
}

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-404-mcp-"));
  portfolio = openPortfolio({ dataDir });
  toClose.push(() => portfolio.close());
  client = await connect(portfolio);
});

afterEach(async () => {
  for (const close of toClose.splice(0).reverse()) await close();
  rmSync(dataDir, { recursive: true, force: true });
});

type Result = { isError: boolean; text: string; data: Record<string, unknown> };
async function call(c: Client, args: Record<string, unknown>): Promise<Result> {
  const r = await c.callTool({ name: "list_items", arguments: args });
  const text = ((r.content ?? []) as Array<{ type: string; text?: string }>)
    .filter((x) => x.type === "text")
    .map((x) => x.text ?? "")
    .join("\n");
  return { isError: r.isError === true, text, data: (r.structuredContent ?? {}) as Record<string, unknown> };
}
const items = (r: Result) => r.data.items as Record<string, unknown>[];

describe("404 · list_items lê tudo, só leitura", () => {
  it("só existe list_items, só leitura, com os 5 tipos no esquema", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual([
      "list_items",
      "create_item",
      "update_item",
      "delete_item",
      "restore_item",
    ]); // 604a: + 4 de gravar
    expect(tools[0]?.annotations?.readOnlyHint).toBe(true);
    const kind = ((tools[0]?.inputSchema.properties ?? {}) as Record<string, { enum?: string[] }>).kind;
    expect(kind?.enum).toEqual(["delivery", "feedback", "course", "outcome", "competency", "appraisal", "pdi"]);
  });

  it("Critério 6 · com um Portfolio em que toda escrita lança erro, os 5 tipos respondem", async () => {
    portfolio.deliveries.create({ date: "2026-01-02", title: "E" });
    portfolio.feedbacks.create({ date: "2026-01-03", said: "F" });
    portfolio.courses.create({ name: "C", status: "in_progress" });
    portfolio.outcomes.create({ date: "2026-01-04", description: "R" });
    const g = portfolio.pdi.goals.create({ term: "short", text: "Objetivo" });
    portfolio.pdi.actions.create({ goalId: g.id, title: "A", dueDate: "2999-01-01" });

    const boom = () => {
      throw new Error("escrita proibida");
    };
    const guard = <T extends object>(o: T, keys: string[]): T =>
      new Proxy(o, { get: (t, k, r) => (keys.includes(String(k)) ? boom : Reflect.get(t, k, r)) });
    const writes = ["create", "update", "remove", "restore", "purge"];
    const readOnly = guard(
      {
        ...portfolio,
        deliveries: guard(portfolio.deliveries, writes),
        feedbacks: guard(portfolio.feedbacks, writes),
        courses: guard(portfolio.courses, writes),
        outcomes: guard(portfolio.outcomes, writes),
        trash: guard(portfolio.trash, writes),
        pdi: guard(
          {
            ...portfolio.pdi,
            goals: guard(portfolio.pdi.goals, writes),
            actions: guard(portfolio.pdi.actions, writes),
          },
          writes,
        ),
      },
      ["backup", ...writes],
    ) as Portfolio;
    const c = await connect(readOnly);
    for (const kind of ["delivery", "feedback", "course", "outcome", "pdi"]) {
      const r = await call(c, { kind });
      expect(r.isError, `${kind}: ${r.text}`).toBe(false);
    }
  });

  it("Critério 1 · Feedbacks do mais recente ao mais antigo, com rótulos da tela; year filtra", async () => {
    portfolio.feedbacks.create({ date: "2025-05-01", said: "Antigo", type: "praise" });
    portfolio.feedbacks.create({
      date: "2026-11-03",
      said: "Ótima demo",
      type: "improvement",
      giver: "Ana",
      context: "one_on_one",
    });
    const r = await call(client, { kind: "feedback" });
    expect(items(r).map((i) => i.said)).toEqual(["Ótima demo", "Antigo"]);
    expect(items(r)[0]).toEqual({
      id: expect.any(Number),
      date: "2026-11-03",
      giver: "Ana",
      context: "one_on_one",
      type: "improvement",
      said: "Ótima demo",
    });
    expect(r.text).toContain("- #2 · 2026-11-03 · Ponto de melhoria · de Ana · 1:1 · Ótima demo");
    expect(r.text).toContain("- #1 · 2025-05-01 · Elogio · de não informado · não informado · Antigo");
    expect(r.data.truncated).toBe(false);
    expect(items(await call(client, { kind: "feedback", year: 2025 })).map((i) => i.said)).toEqual(["Antigo"]);
  });

  it("Critério 2 · Cursos: em andamento primeiro, depois conclusão mais recente", async () => {
    portfolio.courses.create({ name: "Velho", status: "completed", completedOn: "2024-02-01", hours: 10 });
    portfolio.courses.create({ name: "Novo", status: "completed", completedOn: "2026-02-01", institution: "Alura" });
    portfolio.courses.create({ name: "Andando", status: "in_progress", learned: "Testes" });
    const r = await call(client, { kind: "course" });
    expect(items(r).map((i) => i.name)).toEqual(["Andando", "Novo", "Velho"]);
    expect(Object.keys(items(r)[0] ?? {}).sort()).toEqual(
      ["completedOn", "hours", "id", "institution", "learned", "name", "status"].sort(),
    );
    expect(r.text).toContain("- #3 · Andando · não informado · Em andamento · não informado · Aprendi: Testes");
    expect(r.text).toContain("- #1 · Velho · não informado · Concluído em 2024-02-01 · 10 h · Aprendi: não informado");
  });

  it("Critério 3 e 5 · Resultados com Entregas ligadas fora da Lixeira", async () => {
    const keep = portfolio.deliveries.create({ date: "2026-01-01", title: "Fica" });
    const gone = portfolio.deliveries.create({ date: "2026-01-02", title: "Vai" });
    portfolio.outcomes.create({ date: "2025-03-01", description: "Antes" });
    portfolio.outcomes.create({
      date: "2026-04-01",
      description: "Menos erros",
      metric: "-30%",
      deliveryIds: [keep.id, gone.id],
    });
    portfolio.deliveries.remove(gone.id);
    const r = await call(client, { kind: "outcome" });
    expect(items(r).map((i) => i.description)).toEqual(["Menos erros", "Antes"]);
    expect(items(r)[0]?.deliveries).toEqual([{ id: keep.id, date: "2026-01-01", title: "Fica" }]);
    expect(r.text).toContain("- #2 · 2026-04-01 · Menos erros · Métrica: -30% · Entregas: Fica");
    expect(r.text).not.toContain("Vai");
  });

  it("Critério 4 · PDI por prazo, com Objetivos e Ações (situação e atrasada)", async () => {
    const g = portfolio.pdi.goals.create({ term: "medium", text: "Liderar time" });
    const a = portfolio.pdi.actions.create({ goalId: g.id, title: "Mentorar", dueDate: "2000-01-01" });
    portfolio.pdi.actions.create({ goalId: g.id, title: "Ler livro", dueDate: "2999-01-01" });
    portfolio.pdi.actions.update(a.id, { status: "doing" });
    const r = await call(client, { kind: "pdi" });
    const blocks = r.data.blocks as { term: string; goals: { text: string; actions: unknown[] }[] }[];
    expect(blocks.map((b) => b.term)).toEqual(["short", "medium", "long"]);
    expect(blocks[1]?.goals[0]?.text).toBe("Liderar time");
    expect(blocks[1]?.goals[0]?.actions).toContainEqual({
      id: a.id,
      title: "Mentorar",
      dueDate: "2000-01-01",
      status: "doing",
      overdue: true,
    });
    expect(r.text).toContain("Médio prazo:");
    expect(r.text).toContain(`Objetivo #${g.id}: Liderar time`);
    expect(r.text).toContain(`  - #${a.id} · Mentorar · prazo 2000-01-01 · Em andamento · ATRASADA`);
    expect(r.text).toMatch(/ {2}- #\d+ · Ler livro · prazo 2999-01-01 · A fazer/);
  });

  it("Critério 5 · nada da Lixeira aparece, em nenhum tipo", async () => {
    portfolio.deliveries.remove(portfolio.deliveries.create({ date: "2026-01-01", title: "LIXO-E" }).id);
    portfolio.feedbacks.remove(portfolio.feedbacks.create({ date: "2026-01-01", said: "LIXO-F" }).id);
    portfolio.courses.remove(portfolio.courses.create({ name: "LIXO-C", status: "in_progress" }).id);
    portfolio.outcomes.remove(portfolio.outcomes.create({ date: "2026-01-01", description: "LIXO-R" }).id);
    const g = portfolio.pdi.goals.create({ term: "long", text: "LIXO-O" });
    const keep = portfolio.pdi.goals.create({ term: "long", text: "Fica" });
    const a = portfolio.pdi.actions.create({ goalId: keep.id, title: "LIXO-A", dueDate: "2999-01-01" });
    portfolio.pdi.goals.remove(g.id);
    portfolio.pdi.actions.remove(a.id);
    for (const kind of ["delivery", "feedback", "course", "outcome", "pdi"]) {
      const r = await call(client, { kind });
      expect(r.text).not.toContain("LIXO");
      expect(JSON.stringify(r.data)).not.toContain("LIXO");
    }
  });

  it("Corte · 101 Feedbacks devolvem 100, truncated e total, com a frase final", async () => {
    for (let i = 0; i < 101; i++)
      portfolio.feedbacks.create({ date: `2026-01-${String((i % 28) + 1).padStart(2, "0")}`, said: `F${i}` });
    const r = await call(client, { kind: "feedback" });
    expect(items(r)).toHaveLength(100);
    expect(r.data).toMatchObject({ total: 101, truncated: true });
    expect(r.text.endsWith("Mostrando 100 de 101, do mais recente. Use 'year' para ver um ano.")).toBe(true);
  });

  it("Corte · Feedbacks longos param nos 30.000 caracteres sem item pela metade", async () => {
    const long = (n: number) => `${n}`.padEnd(5000, "x");
    for (let i = 0; i < 10; i++) portfolio.feedbacks.create({ date: "2026-02-01", said: long(i) });
    const r = await call(client, { kind: "feedback" });
    expect(r.text.length).toBeLessThanOrEqual(30_000);
    expect(r.data.truncated).toBe(true);
    expect(r.data.total).toBe(10);
    const shown = items(r);
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(10);
    for (const i of shown) expect(r.text).toContain(String(i.said));
    expect(r.text).toContain(`Mostrando ${shown.length} de 10`);
  });

  it("Critério 8 · tipo inválido devolve a lista dos 5 tipos", async () => {
    const r = await call(client, { kind: "xyz" });
    expect(r.isError).toBe(true);
    expect(r.text).toContain(KIND_INVALID);
  });

  it.each(["course", "pdi"])("year com %s devolve erro claro", async (kind) => {
    const r = await call(client, { kind, year: 2026 });
    expect(r.isError).toBe(true);
    expect(r.text).toBe(YEAR_NOT_ALLOWED);
  });
});
