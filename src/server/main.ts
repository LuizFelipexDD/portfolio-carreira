import { resolve } from "node:path";
import { backupDirFor } from "../core/index.ts";
import { buildApp } from "./app.ts";

// Configuração por variáveis de ambiente (.env.example).
// No Docker: DATA_DIR=/data, BACKUP_DIR=/backups, LISTEN_PORT=3000, LISTEN_HOST=0.0.0.0.
const appPort = Number(process.env.APP_PORT ?? 3210);
const listenPort = Number(process.env.LISTEN_PORT ?? appPort);
const listenHost = process.env.LISTEN_HOST ?? "localhost";
const dataDir = resolve(process.env.DATA_DIR ?? ".data-dev");
// Fora do Docker (sem BACKUP_DIR ou com ele vazio): <DATA_DIR>/backups, nunca ./backups.
const backupDir = backupDirFor(process.env.BACKUP_DIR, dataDir);

// Se a cópia de antes de migrar (ou a migração) falhar, o buildApp já registrou o motivo: sai sem ligar (ADR 0007).
const app = await buildApp({ dataDir, port: appPort, logger: true, backupDir }).catch(() => process.exit(1));

const shutdown = async () => {
  await app.close();
  process.exit(0);
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

try {
  await app.listen({ port: listenPort, host: listenHost });
  app.log.info(`Portfólio de Carreira em http://localhost:${appPort}`);
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
