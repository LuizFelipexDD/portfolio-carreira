/**
 * Backup na mão (spec M0, decisão 8; ADR 0003). Mesma regra da partida do servidor.
 * No Docker: docker exec portfolio-carreira node src/cli/backup.ts (BACKUP_DIR=/backups vem da imagem).
 * Fora dele: npm run backup (DATA_DIR padrão ./.data-dev; sem BACKUP_DIR, grava em <DATA_DIR>/backups).
 */
import { resolve } from "node:path";
import { backupDirFor, openPortfolio, type Portfolio } from "../core/index.ts";

const dataDir = resolve(process.env.DATA_DIR ?? ".data-dev");
const backupDir = backupDirFor(process.env.BACKUP_DIR, dataDir);

// Só o servidor migra um banco com dados (ADR 0007): aqui, banco atrás do código é recusado sem mudar nada.
let portfolio: Portfolio;
try {
  portfolio = openPortfolio({ dataDir, migration: "new-database-only" });
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
try {
  const { name, cleanupError } = await portfolio.backup(backupDir);
  console.log(name);
  if (cleanupError) console.error(`Backup feito, mas não consegui apagar as cópias antigas: ${cleanupError.message}`);
} catch (error) {
  console.error(`Não consegui fazer o backup: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  portfolio.close();
}
