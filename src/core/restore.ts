import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import Database from "better-sqlite3";
import { backupDatabase, createFolder, stampOf } from "./backup.ts";
import { latestSchemaVersion } from "./db.ts";

/** Recusa ou falha do restaurar: a mensagem já está em português, pronta para o usuário. */
export class RestoreError extends Error {
  override name = "RestoreError";
}

export const RESTORE_RUNNING_MESSAGE =
  "Não restaurei a cópia: o sistema ainda está ligado. Pare com `docker compose stop` e rode de novo.";

export type RestoreOptions = {
  dataDir: string;
  backupDir: string;
  /** Pasta da cópia a restaurar (AAAA-MM-DD_HHMMSS com portfolio.db, manifest.json e attachments/). */
  source: string;
  now: Date;
  /** Só para testes: troca o rename da etapa de troca para simular uma falha no meio. */
  rename?: (from: string, to: string) => void;
};

/**
 * safetyBackup: nome da cópia do estado de antes (só dos anexos quando não havia banco; null sem nada).
 * leftoverSaved: nome da pasta onde ficou a sobra .restore-old de um restaurar interrompido.
 */
export type RestoreResult = { safetyBackup: string | null; leftoverSaved: string | null };

/** Prefixos das pastas guardadas pelo restaurar. Não seguem AAAA-MM-DD_HHMMSS, então a limpeza nunca as apaga. */
export const LEFTOVER_PREFIX = "sobra-restaurar_";
export const ATTACHMENTS_PREFIX = "anexos-antes-de-restaurar_";

/** Copia `from` para uma pasta nova `<prefixo><AAAA-MM-DD_HHMMSS>` em backupDir e devolve o nome. Em falha, não deixa pasta pela metade. */
function keepAside(from: string, backupDir: string, prefix: string, now: Date): string {
  mkdirSync(backupDir, { recursive: true });
  const folder = createFolder(backupDir, `${prefix}${stampOf(now)}`);
  try {
    cpSync(from, folder.path, { recursive: true });
  } catch (error) {
    rmSync(folder.path, { recursive: true, force: true });
    throw error;
  }
  return folder.name;
}

const refuse = (message: string): never => {
  throw new RestoreError(message);
};

/** Abre só para leitura e confere integridade e versão. Lança RestoreError se não servir. */
function checkDatabase(file: string, latest: number): number {
  let db: Database.Database | undefined;
  try {
    db = new Database(file, { readonly: true, fileMustExist: true });
    if (db.pragma("integrity_check", { simple: true }) !== "ok") throw new Error("integrity_check");
    const version = db.pragma("user_version", { simple: true }) as number;
    if (version > latest) {
      refuse(
        `Não restaurei: a cópia é de uma versão mais nova do programa (banco na versão ${version}; este programa vai até a ${latest}). Atualize o programa antes de restaurar.`,
      );
    }
    return version;
  } catch (error) {
    if (error instanceof RestoreError) throw error;
    return refuse("Não restaurei: o portfolio.db da cópia não é um banco válido ou está corrompido.");
  } finally {
    db?.close();
  }
}

/** Etapa 1: valida a cópia sem tocar em nada (o banco é conferido numa cópia temporária, fora da pasta). */
function validateSource(source: string, latest: number): void {
  if (!existsSync(source) || !statSync(source).isDirectory()) {
    refuse(`Não restaurei: a pasta da cópia não existe (${source}).`);
  }
  let manifest: unknown;
  try {
    manifest = JSON.parse(readFileSync(join(source, "manifest.json"), "utf8"));
  } catch {
    refuse("Não restaurei: esta pasta não é uma cópia de segurança (falta um manifest.json legível).");
  }
  const schemaVersion = (manifest as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (typeof schemaVersion !== "number" || !Number.isInteger(schemaVersion) || schemaVersion < 0) {
    refuse("Não restaurei: o manifest.json da cópia não diz a versão do banco.");
  }
  if ((schemaVersion as number) > latest) {
    refuse(
      `Não restaurei: a cópia é de uma versão mais nova do programa (versão ${schemaVersion}; este programa vai até a ${latest}). Atualize o programa antes de restaurar.`,
    );
  }
  if (!existsSync(join(source, "portfolio.db"))) refuse("Não restaurei: a cópia não tem o arquivo portfolio.db.");
  const scratch = mkdtempSync(join(tmpdir(), "portfolio-restore-check-"));
  try {
    cpSync(join(source, "portfolio.db"), join(scratch, "portfolio.db"));
    checkDatabase(join(scratch, "portfolio.db"), latest);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/**
 * Restaura uma cópia de segurança (ticket 606, ADR 0003). Ordem obrigatória:
 * valida, confere se o programa está parado, prepara em .restore-new, guarda o estado atual, troca.
 * Não migra: quem migra é o servidor ao abrir (ADR 0007).
 */
export async function restoreBackup(options: RestoreOptions): Promise<RestoreResult> {
  const dataDir = resolve(options.dataDir);
  const source = resolve(options.source);
  const rename = options.rename ?? renameSync;
  const latest = latestSchemaVersion();
  const newDir = join(dataDir, ".restore-new");
  const oldDir = join(dataDir, ".restore-old");
  const dbFile = join(dataDir, "portfolio.db");
  const attachments = join(dataDir, "attachments");

  validateSource(source, latest);

  // Etapa 2: com o servidor ligado, o banco está em WAL e preso; a troca do modo falha na hora.
  let current: Database.Database | undefined;
  if (existsSync(dbFile)) {
    try {
      current = new Database(dbFile, { timeout: 0 });
      const mode = current.pragma("journal_mode = DELETE", { simple: true });
      if (mode !== "delete") refuse(RESTORE_RUNNING_MESSAGE);
    } catch (error) {
      current?.close();
      if (error instanceof RestoreError) throw error;
      if ((error as { code?: string }).code === "SQLITE_BUSY") refuse(RESTORE_RUNNING_MESSAGE);
      refuse(
        `Não restaurei: não consegui abrir o banco atual (${error instanceof Error ? error.message : String(error)}).`,
      );
    }
  }

  let leftoverSaved: string | null = null;
  let safetyBackup: string | null = null;
  try {
    // Etapa 7: sobra de um restaurar interrompido no meio da troca. Nada é apagado: a sobra vai
    // para uma pasta própria em BACKUP_DIR, que a limpeza das 30 cópias não reconhece e nunca apaga.
    if (existsSync(oldDir)) {
      try {
        leftoverSaved = keepAside(oldDir, options.backupDir, LEFTOVER_PREFIX, options.now);
      } catch (error) {
        refuse(
          `Não restaurei: achei a sobra de um restaurar anterior que parou no meio e não consegui guardá-la (${error instanceof Error ? error.message : String(error)}). Nada foi trocado.`,
        );
      }
      try {
        rmSync(oldDir, { recursive: true, force: true });
      } catch {
        refuse(
          `Não restaurei: guardei a sobra de um restaurar anterior em ${leftoverSaved}, mas não consegui tirá-la da pasta de dados. Nada foi trocado.`,
        );
      }
    }

    // Etapa 3: prepara a cópia ao lado dos dados; a pasta de origem nunca é alterada.
    rmSync(newDir, { recursive: true, force: true });
    mkdirSync(newDir, { recursive: true });
    cpSync(join(source, "portfolio.db"), join(newDir, "portfolio.db"));
    if (existsSync(join(source, "attachments"))) {
      cpSync(join(source, "attachments"), join(newDir, "attachments"), { recursive: true });
    }
    checkDatabase(join(newDir, "portfolio.db"), latest);

    // Etapa 4: guarda o estado atual, com anexos; a limpeza nunca apaga a cópia sendo restaurada.
    if (current) {
      try {
        const made = await backupDatabase(current, options.backupDir, options.now, {
          attachmentsFrom: attachments,
          protect: [source],
        });
        safetyBackup = made.name;
      } catch (error) {
        refuse(
          `Não restaurei: não consegui guardar uma cópia do estado atual antes de trocar (${error instanceof Error ? error.message : String(error)}). Nada foi trocado.`,
        );
      }
    } else if (existsSync(attachments)) {
      // Sem banco, mas com anexos: eles também não podem se perder na troca.
      try {
        safetyBackup = keepAside(attachments, options.backupDir, ATTACHMENTS_PREFIX, options.now);
      } catch (error) {
        refuse(
          `Não restaurei: não consegui guardar uma cópia dos anexos atuais antes de trocar (${error instanceof Error ? error.message : String(error)}). Nada foi trocado.`,
        );
      }
    }
  } catch (error) {
    current?.close();
    rmSync(newDir, { recursive: true, force: true });
    throw error;
  }
  current?.close();

  // Etapa 5: troca por renomes; cada passo feito entra na lista para poder ser desfeito.
  const done: [string, string][] = [];
  const move = (from: string, to: string) => {
    rename(from, to);
    done.push([from, to]);
  };
  try {
    mkdirSync(oldDir, { recursive: true });
    if (existsSync(attachments)) move(attachments, join(oldDir, "attachments"));
    if (existsSync(join(newDir, "attachments"))) move(join(newDir, "attachments"), attachments);
    if (existsSync(dbFile)) move(dbFile, join(oldDir, "portfolio.db"));
    move(join(newDir, "portfolio.db"), dbFile);
  } catch {
    // Etapa 6: desfaz na ordem inversa. Mesmo se o desfazer falhar, a mensagem é a mesma.
    let undone = true;
    for (const [from, to] of done.reverse()) {
      try {
        renameSync(to, from);
      } catch {
        undone = false;
      }
    }
    if (undone) {
      rmSync(oldDir, { recursive: true, force: true });
      rmSync(newDir, { recursive: true, force: true });
    }
    const name = safetyBackup ?? basename(source);
    refuse(
      undone
        ? `Não restaurei: a troca falhou. Nada foi trocado. Se algo parecer errado, restaure a cópia ${name}.`
        : `Não restaurei: a troca falhou no meio e não consegui desfazê-la por completo. Para voltar ao estado de antes, restaure a cópia ${name}.`,
    );
  }
  rmSync(newDir, { recursive: true, force: true });
  rmSync(oldDir, { recursive: true, force: true });
  return { safetyBackup, leftoverSaved };
}
