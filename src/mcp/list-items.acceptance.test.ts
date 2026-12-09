// Ticket 002 · Testes de aceitação na costura do MCP (Vitest + InMemoryTransport + Client do SDK oficial).
// Contrato em docs/specs/tests/002.md: createMcpServer({ portfolio }) devolve o McpServer "portfolio",
// que se liga a qualquer transporte; main.ts só o liga ao stdio.
// Os dados entram pela interface pública do Core numa pasta temporária: nunca toca em /data nem em .data-dev.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio, type Portfolio } from "../core/index.ts";
import { createMcpServer } from "./server.ts";

type Item = { id: number; date: string; title: string };
type JsonSchema = {
  properties?: Record<string, { enum?: unknown[]; type?: unknown }>;
  required?: string[];
};

let dataDir: string;
let portfolio: Portfolio;
let client: Client;
const toClose: Array<() => Promise<unknown> | unknown> = [];

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-002-mcp-"));
  portfolio = openPortfolio({ dataDir });
  toClose.push(() => portfolio.close());

  const server = createMcpServer({ portfolio });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  toClose.push(() => server.close());

  client = new Client({ name: "tester-002", version: "0.0.0" });
  await client.connect(clientTransport);
  toClose.push(() => client.close());
});

afterEach(async () => {
  for (const close of toClose.splice(0).reverse()) await close();
  rmSync(dataDir, { recursive: true, force: true });
});

async function listDeliveries(args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name: "list_items", arguments: { kind: "delivery", ...args } });
  const structured = result.structuredContent as { items?: Item[] } | undefined;
  const content = (result.content ?? []) as Array<{ type: string; text?: string }>;
  const text = content
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n");
  return { isError: result.isError === true, items: structured?.items, text };
}

describe("002 · MCP", () => {
  it("O servidor se apresenta à IA com o nome portfolio", () => {
    expect(client.getServerVersion()?.name).toBe("portfolio");
  });

  describe("Critério 1 · a IA vê list_items na lista de ferramentas", () => {
    it("Dado 2 Entregas salvas, quando a IA pede a lista de ferramentas, então vê list_items, com kind (delivery) obrigatório e year opcional", async () => {
      portfolio.deliveries.create({ date: "2026-03-10", title: "Migrei o faturamento" });
      portfolio.deliveries.create({ date: "2026-11-20", title: "Lancei o painel" });

      const { tools } = await client.listTools();
      const tool = tools.find((t) => t.name === "list_items");

      expect(tool, `ferramentas: ${tools.map((t) => t.name).join(", ")}`).toBeDefined();
      expect(tool?.description?.trim().length ?? 0).toBeGreaterThan(0);

      const schema = tool?.inputSchema as JsonSchema;
      expect(schema.properties?.kind?.enum).toContain("delivery");
      expect(schema.required).toContain("kind");
      expect(schema.properties).toHaveProperty("year");
      expect(schema.required ?? []).not.toContain("year");
    });
  });

  describe("Critério 2 · list_items com tipo Entrega devolve as Entregas, da mais recente para a mais antiga", () => {
    it("Dado 2 Entregas salvas, quando a IA chama list_items com kind delivery, então recebe as 2, com título e data, a mais recente primeiro", async () => {
      portfolio.deliveries.create({ date: "2026-03-10", title: "Migrei o faturamento" });
      portfolio.deliveries.create({ date: "2026-11-20", title: "Lancei o painel" });

      const { isError, items, text } = await listDeliveries();

      expect(isError).toBe(false);
      expect(items?.map(({ date, title }) => ({ date, title }))).toEqual([
        { date: "2026-11-20", title: "Lancei o painel" },
        { date: "2026-03-10", title: "Migrei o faturamento" },
      ]);
      for (const item of items ?? []) expect(typeof item.id).toBe("number");

      // O texto curto em português também traz título e data, na mesma ordem.
      for (const piece of ["Lancei o painel", "2026-11-20", "Migrei o faturamento", "2026-03-10"]) {
        expect(text).toContain(piece);
      }
      expect(text.indexOf("Lancei o painel")).toBeLessThan(text.indexOf("Migrei o faturamento"));
    });

    it("Dado Entregas no mesmo dia, quando a IA lista, então a criada por último vem antes (mesma ordem da tela)", async () => {
      portfolio.deliveries.create({ date: "2026-11-20", title: "Novembro A" });
      portfolio.deliveries.create({ date: "2026-11-20", title: "Novembro B" });

      const { items } = await listDeliveries();

      expect(items?.map((i) => i.title)).toEqual(["Novembro B", "Novembro A"]);
    });

    it("Dado Entregas em anos diferentes, quando a IA passa year, então só recebe as daquele ano", async () => {
      portfolio.deliveries.create({ date: "2025-12-31", title: "Fim de 2025" });
      portfolio.deliveries.create({ date: "2026-01-01", title: "Começo de 2026" });

      const { items } = await listDeliveries({ year: 2026 });

      expect(items?.map((i) => i.title)).toEqual(["Começo de 2026"]);
    });

    it("Dado nenhuma Entrega, quando a IA lista, então recebe lista vazia e um texto dizendo que não há Entregas", async () => {
      const { isError, items, text } = await listDeliveries();

      expect(isError).toBe(false);
      expect(items).toEqual([]);
      expect(text).toMatch(/nenhuma entrega/i);
    });
  });

  describe("Lixeira · Entregas apagadas não aparecem para a IA", () => {
    it("Dado 3 Entregas e 1 delas na Lixeira, quando a IA lista, então recebe só as 2 que não foram apagadas", async () => {
      portfolio.deliveries.create({ date: "2026-03-10", title: "Migrei o faturamento" });
      const trashed = portfolio.deliveries.create({ date: "2026-06-01", title: "Rascunho apagado" });
      portfolio.deliveries.create({ date: "2026-11-20", title: "Lancei o painel" });
      expect(portfolio.deliveries.remove(trashed.id)).toBe(true);

      const { items, text } = await listDeliveries();

      expect(items?.map((i) => i.title)).toEqual(["Lancei o painel", "Migrei o faturamento"]);
      expect(items?.some((i) => i.id === trashed.id)).toBe(false);
      expect(text).not.toContain("Rascunho apagado");
    });
  });
});
