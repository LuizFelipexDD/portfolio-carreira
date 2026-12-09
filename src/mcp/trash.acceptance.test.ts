// Ticket 101 · Critério 7 na costura do MCP: a IA não vê o que está na Lixeira e vê o que foi editado ou restaurado.
// Mesmo arranjo do 002 (InMemoryTransport + Client do SDK). Dados pelo Core, numa pasta temporária.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio, type Portfolio } from "../core/index.ts";
import { createMcpServer } from "./server.ts";

type Item = { id: number; date: string; title: string };

let dataDir: string;
let portfolio: Portfolio;
let client: Client;
const toClose: Array<() => Promise<unknown> | unknown> = [];

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "portfolio-101-mcp-"));
  portfolio = openPortfolio({ dataDir });
  toClose.push(() => portfolio.close());
  const server = createMcpServer({ portfolio });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  toClose.push(() => server.close());
  client = new Client({ name: "tester-101", version: "0.0.0" });
  await client.connect(clientTransport);
  toClose.push(() => client.close());
});

afterEach(async () => {
  for (const close of toClose.splice(0).reverse()) await close();
  rmSync(dataDir, { recursive: true, force: true });
});

async function items(): Promise<Item[]> {
  const result = await client.callTool({ name: "list_items", arguments: { kind: "delivery" } });
  expect(result.isError).not.toBe(true);
  return (result.structuredContent as { items: Item[] }).items;
}

describe("101 · MCP", () => {
  it("Critério 7 · Depois de apagar, list_items não traz a Entrega", async () => {
    const keep = portfolio.deliveries.create({ date: "2026-12-01", title: "Fica" });
    const gone = portfolio.deliveries.create({ date: "2026-12-09", title: "Na Lixeira" });

    portfolio.deliveries.remove(gone.id);

    expect((await items()).map((i) => i.id)).toEqual([keep.id]);
  });

  it("Critério 7 · Depois de restaurar, list_items volta a trazer a Entrega", async () => {
    const d = portfolio.deliveries.create({ date: "2026-12-09", title: "Restaurada" });
    portfolio.deliveries.remove(d.id);

    expect(portfolio.trash.restore("delivery", d.id)).toBe(true);

    expect(await items()).toEqual([expect.objectContaining({ id: d.id, title: "Restaurada" })]);
  });

  it("Critério 1 · Depois de editar, list_items mostra o título e a data novos", async () => {
    const d = portfolio.deliveries.create({ date: "2026-12-09", title: "Antigo" });

    portfolio.deliveries.update(d.id, { date: "2026-12-08", title: "Novo" });

    expect(await items()).toEqual([expect.objectContaining({ id: d.id, date: "2026-12-08", title: "Novo" })]);
  });
});
