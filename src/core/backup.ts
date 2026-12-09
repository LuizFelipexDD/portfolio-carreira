import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type Database from "better-sqlite3";

/** Quantos backups ficam (ADR 0003). */
export const BACKUPS_KEPT = 30;

/** Só pastas com este nome são backups do sistema; o resto da pasta nunca é tocado. */
const BACKUP_NAME = /^\d{4}-\d{2}-\d{2}_\d{6}(-\d+)?$/;

export type BackupResult = { name: string; path: string };

const pad = (n: number) => String(n).padStart(2, "0");

/** AAAA-MM-DD_HHMMSS na hora local do processo (TZ). */
const stampOf = (t: Date) =>
  `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}_${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}`;

/** Cria a pasta do backup sem sobrescrever outra do mesmo segundo (-2, -3...). */
function createFolder(backupDir: string, stamp: string): BackupResult {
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

/** Apaga os backups mais antigos, deixando os BACKUPS_KEPT mais recentes. */
function prune(backupDir: string): void {
  const backups = readdirSync(backupDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && BACKUP_NAME.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  for (const name of backups.slice(0, Math.max(0, backups.length - BACKUPS_KEPT))) {
    rmSync(join(backupDir, name), { recursive: true, force: true });
  }
}

/** Backup consistente pela API do SQLite, mais manifest.json, e depois a limpeza dos antigos. */
export async function backupDatabase(db: Database.Database, backupDir: string, now: Date): Promise<BackupResult> {
  mkdirSync(backupDir, { recursive: true });
  const result = createFolder(backupDir, stampOf(now));
  try {
    await db.backup(join(result.path, "portfolio.db"));
    const deliveries = db
      .prepare<[], { n: number }>("SELECT count(*) AS n FROM delivery WHERE deleted_at IS NULL")
      .get();
    const manifest = {
      createdAt: now.toISOString(),
      schemaVersion: db.pragma("user_version", { simple: true }) as number,
      counts: { deliveries: deliveries?.n ?? 0 },
    };
    writeFileSync(join(result.path, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  } catch (error) {
    // Backup pela metade não conta: some para não ocupar uma das 30 vagas.
    rmSync(result.path, { recursive: true, force: true });
    throw error;
  }
  prune(backupDir);
  return result;
}
