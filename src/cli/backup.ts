/**
 * Backup na mão (spec M0, decisão 8; ADR 0003). Mesma regra da partida do servidor.
 * No Docker: docker exec portfolio-carreira node src/cli/backup.ts
 * Fora dele: npm run backup (DATA_DIR padrão ./.data-dev, BACKUP_DIR padrão ./backups).
 */
import { resolve } from "node:path";
import { openPortfolio } from "../core/index.ts";

const dataDir = resolve(process.env.DATA_DIR ?? ".data-dev");
const backupDir = resolve(process.env.BACKUP_DIR ?? "backups");

const portfolio = openPortfolio({ dataDir });
try {
  const { name } = await portfolio.backup(backupDir);
  console.log(name);
} catch (error) {
  console.error(`Não consegui fazer o backup: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  portfolio.close();
}
