/**
 * Restaurar uma cópia de segurança (ticket 606, ADR 0003). Com o sistema parado:
 * node src/cli/restore.ts <pasta-da-cópia>. DATA_DIR e BACKUP_DIR vêm do ambiente, como no backup.ts.
 * Não migra: o servidor migra ao ligar. Sucesso: saída 0. Recusa ou falha: saída 1 e mensagem no stderr.
 */
import { resolve } from "node:path";
import { backupDirFor } from "../core/index.ts";
import { RestoreError, restoreBackup } from "../core/restore.ts";

const source = process.argv[2];
if (!source?.trim()) {
  console.error("Não restaurei: informe a pasta da cópia. Uso: node src/cli/restore.ts <pasta-da-cópia>");
  process.exit(1);
}

const dataDir = resolve(process.env.DATA_DIR ?? ".data-dev");
const backupDir = backupDirFor(process.env.BACKUP_DIR, dataDir);

try {
  const { safetyBackup, leftoverSaved } = await restoreBackup({ dataDir, backupDir, source, now: new Date() });
  if (leftoverSaved) {
    console.log(`Achei a sobra de um restaurar anterior que parou no meio e guardei em ${leftoverSaved}.`);
  }
  console.log(
    safetyBackup ? `Cópia restaurada. O estado de antes ficou guardado na cópia ${safetyBackup}.` : "Cópia restaurada.",
  );
} catch (error) {
  console.error(
    error instanceof RestoreError
      ? error.message
      : `Não restaurei a cópia: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
