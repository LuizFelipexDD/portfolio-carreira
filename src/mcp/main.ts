// Processo MCP por stdio (spec M0, decisão 7). Abre a mesma pasta de dados do servidor HTTP:
// no Docker, DATA_DIR=/data. O stdout é do protocolo; qualquer aviso vai para o stderr.
import { resolve } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { backupDirFor, openPortfolio, type Portfolio } from "../core/index.ts";
import { createMcpServer } from "./server.ts";

const dataDir = resolve(process.env.DATA_DIR ?? ".data-dev");
// Só o servidor migra um banco com dados (ADR 0007): aqui, banco atrás do código é recusado sem mudar nada.
let portfolio: Portfolio;
try {
  portfolio = openPortfolio({ dataDir, migration: "new-database-only" });
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
// ADR 0010: a IA grava só com uma cópia antes, na mesma pasta de cópias do servidor (subpasta ia/).
const server = createMcpServer({ portfolio, backupDir: backupDirFor(process.env.BACKUP_DIR, dataDir) });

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
