import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import type Database from "better-sqlite3";

/** Quantos backups ficam (ADR 0003). */
export const BACKUPS_KEPT = 30;

/** Só pastas com este nome são backups do sistema; o resto da pasta nunca é tocado. */
const BACKUP_NAME = /^\d{4}-\d{2}-\d{2}_\d{6}(-\d+)?$/;

/**
 * Cópia feita. cleanupError só aparece quando a cópia ficou pronta mas a limpeza dos antigos falhou:
 * o backup vale, e quem chamou decide como avisar.
 */
export type BackupResult = { name: string; path: string; cleanupError?: Error };

/**
 * Pasta dos backups: BACKUP_DIR só quando vier preenchido (no Docker, /backups); senão <dataDir>/backups.
 * Assim o dev (.data-dev/backups), os testes e a CLI nunca caem em ./backups, a pasta dos backups reais.
 */
export const backupDirFor = (backupDirEnv: string | undefined, dataDir: string): string =>
  backupDirEnv?.trim() ? resolve(backupDirEnv) : join(dataDir, "backups");

const pad = (n: number) => String(n).padStart(2, "0");

/** AAAA-MM-DD_HHMMSS na hora local do processo (TZ). */
export const stampOf = (t: Date) =>
  `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}_${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}`;

/** Cria a pasta do backup sem sobrescrever outra do mesmo segundo (-2, -3...). */
export function createFolder(backupDir: string, stamp: string): BackupResult {
  for (let n = 1; ; n++) {
    const name = n === 1 ? stamp : `${stamp}-${n}`;
    const path = join(backupDir, name);
    try {
      mkdirSync(path);
      return { name, path };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
}

/**
 * Apaga os backups mais antigos. A cópia recém-criada sempre fica (mesmo com o relógio voltando no tempo),
 * junto com as BACKUPS_KEPT - 1 mais recentes entre as outras.
 */
function prune(backupDir: string, keep: string, protect: string[] = [], kept = BACKUPS_KEPT): void {
  const others = readdirSync(backupDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && BACKUP_NAME.test(entry.name) && entry.name !== keep)
    .filter((entry) => !protect.includes(resolve(backupDir, entry.name)))
    .map((entry) => entry.name)
    .sort();
  for (const name of others.slice(0, Math.max(0, others.length - (kept - 1)))) {
    rmSync(join(backupDir, name), { recursive: true, force: true });
  }
}

/**
 * Opções extras: attachmentsFrom copia essa pasta para attachments/ do backup (606, reusado no 603);
 * keep troca quantas cópias ficam (padrão 30; a IA usa 10 em ia/, ADR 0010); protect lista pastas (caminho absoluto) que a limpeza nunca apaga, como a cópia sendo restaurada.
 */
export type BackupOptions = { attachmentsFrom?: string; protect?: string[]; keep?: number };

/** Backup consistente pela API do SQLite, mais manifest.json, e depois a limpeza dos antigos. */
export async function backupDatabase(
  db: Database.Database,
  backupDir: string,
  now: Date,
  options: BackupOptions = {},
): Promise<BackupResult> {
  mkdirSync(backupDir, { recursive: true });
  const result = createFolder(backupDir, stampOf(now));
  try {
    await db.backup(join(result.path, "portfolio.db"));
    const deliveries = db
      .prepare<[], { n: number }>("SELECT count(*) AS n FROM delivery WHERE deleted_at IS NULL")
      .get();
    // 603a: anexos ativos (antes da migração 0009 a tabela não existe: 0 e 0).
    const hasAttachments = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'attachment'").get();
    const attachments = hasAttachments
      ? db
          .prepare<[], { n: number; bytes: number }>(
            "SELECT count(*) AS n, coalesce(sum(size), 0) AS bytes FROM attachment WHERE deleted_at IS NULL",
          )
          .get()
      : undefined;
    const manifest = {
      createdAt: now.toISOString(),
      schemaVersion: db.pragma("user_version", { simple: true }) as number,
      counts: { deliveries: deliveries?.n ?? 0, attachments: attachments?.n ?? 0 },
      attachmentsBytes: attachments?.bytes ?? 0,
    };
    if (options.attachmentsFrom && existsSync(options.attachmentsFrom)) {
      // A .tmp/ guarda envios pela metade: não vai para a cópia.
      const skip = resolve(options.attachmentsFrom, ".tmp");
      cpSync(options.attachmentsFrom, join(result.path, "attachments"), {
        recursive: true,
        filter: (src) => resolve(src) !== skip && !resolve(src).startsWith(`${skip}${sep}`),
      });
    }
    writeFileSync(join(result.path, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  } catch (error) {
    // Backup pela metade não conta: some para não ocupar uma das 30 vagas.
    rmSync(result.path, { recursive: true, force: true });
    throw error;
  }
  try {
    prune(backupDir, result.name, options.protect, options.keep);
  } catch (error) {
    return { ...result, cleanupError: error instanceof Error ? error : new Error(String(error)) };
  }
  return result;
}
