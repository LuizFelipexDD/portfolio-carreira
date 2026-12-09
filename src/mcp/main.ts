// Processo MCP por stdio (spec M0, decisão 7). Abre a mesma pasta de dados do servidor HTTP:
// no Docker, DATA_DIR=/data. O stdout é do protocolo; qualquer aviso vai para o stderr.
import { resolve } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { openPortfolio } from "../core/index.ts";
import { createMcpServer } from "./server.ts";

const dataDir = resolve(process.env.DATA_DIR ?? ".data-dev");
const portfolio = openPortfolio({ dataDir });
const server = createMcpServer({ portfolio });

let closing = false;
const shutdown = async () => {
  if (closing) return;
  closing = true;
  await server.close();
  portfolio.close();
  process.exit(0);
};
process.stdin.once("end", shutdown);
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

try {
  await server.connect(new StdioServerTransport());
} catch (error) {
  console.error(error);
  portfolio.close();
  process.exit(1);
}
