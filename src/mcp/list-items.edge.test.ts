// Ticket 002 · Casos extras na costura do MCP (sugestão 4 da revisão em docs/reviews/002.md).
// Mesma costura dos testes de aceitação: Vitest + InMemoryTransport + Client do SDK, dados pelo Core numa pasta temporária.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio, type Portfolio } from "../core/index.ts";
import { createMcpServer } from "./server.ts";

let dataDir: string;
let portfolio: Portfolio;
let client: Client;
const toClose: Array<() => Promise<unknown> | unknown> = [];

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-002-mcp-edge-"));
  portfolio = openPortfolio({ dataDir });
  toClose.push(() => portfolio.close());

  const server = createMcpServer({ portfolio });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  toClose.push(() => server.close());

  client = new Client({ name: "tester-002-edge", version: "0.0.0" });
  await client.connect(clientTransport);
  toClose.push(() => client.close());
});

afterEach(async () => {
  for (const close of toClose.splice(0).reverse()) await close();
  rmSync(dataDir, { recursive: true, force: true });
});

const textOf = (content: unknown): string =>
  ((content ?? []) as Array<{ type: string; text?: string }>)
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n");

describe("002 · MCP · casos extras", () => {
  it("Quando a IA pede a lista de ferramentas, então list_items vem marcada como só leitura", async () => {
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === "list_items");

    expect(tool?.annotations?.readOnlyHint).toBe(true);
    expect(tool?.annotations?.destructiveHint ?? false).toBe(false);
  });

  it.each([1800, 10000])(
    "Dado o ano %i, fora da faixa, quando a IA chama list_items, então recebe isError com a mensagem da tela",
    async (year) => {
      portfolio.deliveries.create({ date: "2026-11-20", title: "Lancei o painel" });

      const result = await client.callTool({ name: "list_items", arguments: { kind: "delivery", year } });

      expect(result.isError).toBe(true);
      expect(textOf(result.content)).toBe("Escolha um ano válido.");
      expect(textOf(result.content)).not.toContain("Lancei o painel");
    },
  );
});
