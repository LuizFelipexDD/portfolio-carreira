// Apoio dos testes do 604 (a IA grava): monta o servidor MCP em memória sobre uma pasta temporária (.tmp/).
// Contrato assumido (docs/specs/tests/604a.md): createMcpServer({ portfolio, backupDir, now }).
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { openPortfolio, type Portfolio } from "../core/index.ts";
import { createMcpServer } from "../mcp/server.ts";

export type Result = { isError: boolean; text: string; data: Record<string, unknown> };

export type Rig = {
  root: string;
  dataDir: string;
  backupDir: string;
  portfolio: Portfolio;
  clock: { now: Date };
  /** Conecta outro cliente MCP (com outra conexão ao banco se `own` for true). */
  connect(options?: { own?: boolean; backupDir?: string | undefined; omitBackupDir?: boolean }): Promise<Client>;
  client: Client;
  close(): Promise<void>;
};

/** Chama uma ferramenta; erro lançado pelo protocolo também vira { isError: true } com a mensagem. */
export async function call(client: Client, name: string, args: Record<string, unknown> = {}): Promise<Result> {
  try {
    const r = await client.callTool({ name, arguments: args });
    const text = ((r.content ?? []) as Array<{ type: string; text?: string }>)
      .filter((x) => x.type === "text")
      .map((x) => x.text ?? "")
      .join("\n");
    return { isError: r.isError === true, text, data: (r.structuredContent ?? {}) as Record<string, unknown> };
  } catch (error) {
    return { isError: true, text: error instanceof Error ? error.message : String(error), data: {} };
  }
}

/** Id do item criado: structuredContent.item.id (ou .id). */
export function createdId(r: Result): number {
  const item = (r.data.item ?? r.data) as { id?: unknown };
  if (typeof item.id !== "number") throw new Error(`create_item não devolveu o id: ${JSON.stringify(r)}`);
  return item.id;
}

export async function makeRig(label: string): Promise<Rig> {
  const root = mkdtempSync(join(tmpdir(), `portfolio-${label}-`));
  const dataDir = join(root, "data");
  const backupDir = join(root, "backups");
  mkdirSync(backupDir, { recursive: true });
  const portfolio = openPortfolio({ dataDir });
  const clock = { now: new Date(2026, 11, 12, 9, 0, 0) };
  const closers: Array<() => Promise<unknown> | unknown> = [() => portfolio.close()];

  const connect: Rig["connect"] = async (options = {}) => {
    const own = options.own ? openPortfolio({ dataDir }) : portfolio;
    if (options.own) closers.push(() => own.close());
    const server = createMcpServer({
      portfolio: own,
      ...(options.omitBackupDir ? {} : { backupDir: "backupDir" in options ? options.backupDir : backupDir }),
      now: () => new Date(clock.now),
    } as Parameters<typeof createMcpServer>[0]);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    closers.push(() => server.close());
    const c = new Client({ name: "tester-604a", version: "0.0.0" });
    await c.connect(clientTransport);
    closers.push(() => c.close());
    return c;
  };

  const client = await connect();
  return {
    root,
    dataDir,
    backupDir,
    portfolio,
    clock,
    connect,
    client,
    async close() {
      for (const close of closers.splice(0).reverse()) await close();
      rmSync(root, { recursive: true, force: true });
    },
  };
}
