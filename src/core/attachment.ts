// Anexos do Curso e da Avaliação (ticket 603a, ADR 0009). Um anexo ativo por item, arquivo em <dataDir>/attachments.
// O tipo vem da assinatura do conteúdo; o nome guardado é <uuid>.<ext> e o nome enviado nunca vira caminho.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type Database from "better-sqlite3";

export const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;
export const ATTACHMENT_MIMES = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;
export type AttachmentMime = (typeof ATTACHMENT_MIMES)[number];
/** Dono do anexo. As colunas vêm só daqui, nunca de fora. */
export type AttachmentOwner = "course" | "appraisal";

/** Arquivo solto (sem linha) mais velho que isto sai na limpeza da partida. */
const ORPHAN_AGE_MS = 60 * 60 * 1000;
const NAME_MAX = 200;

export const ATTACHMENT_MESSAGES = {
  type: "Esse tipo de arquivo não é aceito. Use PDF, PNG, JPEG ou WebP.",
  tooBig: (bytes: number | null) =>
    bytes === null
      ? "O arquivo tem mais de 20 MB. O limite é 20 MB."
      : `O arquivo tem ${(Math.ceil((bytes / (1024 * 1024)) * 10) / 10).toLocaleString("pt-BR")} MB. O limite é 20 MB.`,
} as const;

/** O que a lista, a tela e a IA veem: nunca o nome guardado, o sha256 ou o conteúdo. */
export type AttachmentSummary = { name: string; mime: AttachmentMime; size: number };

/** Recusa do anexo, já com a mensagem em português e o status HTTP. */
export class AttachmentError extends Error {
  override name = "AttachmentError";
  readonly status: 400 | 413;
  constructor(status: 400 | 413, message: string) {
    super(message);
    this.status = status;
  }
}

const OWNERS: Record<AttachmentOwner, { table: string; column: string }> = {
  course: { table: "course", column: "course_id" },
  appraisal: { table: "appraisal", column: "appraisal_id" },
};

const EXT: Record<AttachmentMime, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** Tipo pela assinatura (ADR 0009); null se não é nenhum dos 4. */
export function detectMime(bytes: Buffer): AttachmentMime | null {
  if (bytes.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP")
    return "image/webp";
  return null;
}

/** Nome mostrado: sem caracteres de controle, barras nem "..", até 200 caracteres. Vazio vira "arquivo.<ext>". */
export function cleanFileName(raw: string | undefined, mime: AttachmentMime): string {
  let name = raw ?? "";
  try {
    name = decodeURIComponent(name);
  } catch {
    // Já veio sem codificação: usa como está, e a limpeza abaixo cuida do resto.
  }
  name = [...name]
    .filter((c) => {
      const code = c.codePointAt(0) ?? 0;
      return code >= 32 && code !== 127 && c !== "/" && c !== "\\";
    })
    .join("")
    .replace(/\.{2,}/g, ".")
    .trim();
  name = [...name].slice(0, NAME_MAX).join("").trim();
  return name === "" || name === "." ? `arquivo.${EXT[mime]}` : name;
}

type Row = { stored_name: string; original_name: string; mime: AttachmentMime; size: number };

export function createAttachments(db: Database.Database, dataDir: string) {
  const dir = join(dataDir, "attachments");
  const tmpDir = join(dir, ".tmp");

  const statements = Object.fromEntries(
    Object.entries(OWNERS).map(([owner, { table, column }]) => [
      owner,
      {
        ownerActive: db.prepare<[number], { found: number }>(
          `SELECT 1 AS found FROM ${table} WHERE id = ? AND deleted_at IS NULL`,
        ),
        active: db.prepare<[number], Row>(
          `SELECT stored_name, original_name, mime, size FROM attachment WHERE ${column} = ? AND deleted_at IS NULL`,
        ),
        allActive: db.prepare<[], Row & { owner: number }>(
          `SELECT ${column} AS owner, stored_name, original_name, mime, size FROM attachment
           WHERE ${column} IS NOT NULL AND deleted_at IS NULL`,
        ),
        retire: db.prepare<[string, number]>(
          `UPDATE attachment SET deleted_at = ? WHERE ${column} = ? AND deleted_at IS NULL`,
        ),
        insert: db.prepare<[number, string, string, string, number, string, string]>(
          `INSERT INTO attachment (${column}, stored_name, original_name, mime, size, sha256, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ),
      },
    ]),
  ) as Record<
    AttachmentOwner,
    Record<"ownerActive" | "active" | "retire" | "insert" | "allActive", Database.Statement>
  >;
  const storedNames = db.prepare<[], { stored_name: string }>("SELECT stored_name FROM attachment");

  const toSummary = (row: Row): AttachmentSummary => ({ name: row.original_name, mime: row.mime, size: row.size });
  const isActive = (owner: AttachmentOwner, id: number) => statements[owner].ownerActive.get(id) !== undefined;

  // Troca numa transação: o antigo ganha deleted_at e o novo entra; se a linha falhar, nada muda no banco.
  const swap = db.transaction(
    (owner: AttachmentOwner, id: number, stored: string, name: string, mime: string, size: number, hash: string) => {
      const now = new Date().toISOString();
      statements[owner].retire.run(now, id);
      statements[owner].insert.run(id, stored, name, mime, size, hash, now);
    },
  );

  return {
    /** Mapa id do dono → resumo do anexo ativo, para a lista do Curso ou da Avaliação. */
    summaries(owner: AttachmentOwner): Map<number, AttachmentSummary> {
      const rows = statements[owner].allActive.all() as (Row & { owner: number })[];
      return new Map(rows.map((row) => [row.owner, toSummary(row)]));
    },

    /** Grava o anexo. null se o item não existe ou está na Lixeira. Lança AttachmentError se o arquivo não serve. */
    save(owner: AttachmentOwner, id: number, bytes: Buffer, rawName: string | undefined): AttachmentSummary | null {
      if (!isActive(owner, id)) return null;
      const mime = detectMime(bytes);
      if (!mime) throw new AttachmentError(400, ATTACHMENT_MESSAGES.type);
      if (bytes.length > ATTACHMENT_MAX_BYTES) throw new AttachmentError(413, ATTACHMENT_MESSAGES.tooBig(bytes.length));
      const name = cleanFileName(rawName, mime);
      const stored = `${randomUUID()}.${EXT[mime]}`;
      const finalPath = join(dir, stored);
      const tmpPath = join(tmpDir, `${stored}.part`);
      mkdirSync(tmpDir, { recursive: true });
      try {
        writeFileSync(tmpPath, bytes, { flag: "wx" });
        renameSync(tmpPath, finalPath);
        swap(owner, id, stored, name, mime, bytes.length, createHash("sha256").update(bytes).digest("hex"));
      } catch (error) {
        rmSync(tmpPath, { force: true });
        rmSync(finalPath, { force: true });
        throw error;
      }
      return { name, mime, size: bytes.length };
    },

    /** Arquivo para abrir. null sem anexo ou com o item fora (inexistente ou na Lixeira). */
    open(owner: AttachmentOwner, id: number): (AttachmentSummary & { path: string }) | null {
      if (!isActive(owner, id)) return null;
      const row = statements[owner].active.get(id) as Row | undefined;
      return row ? { ...toSummary(row), path: join(dir, row.stored_name) } : null;
    },

    /** Remove o anexo ativo (o antigo ganha deleted_at e sai na limpeza de 30 dias). false se o item não está ativo. */
    remove(owner: AttachmentOwner, id: number): boolean {
      if (!isActive(owner, id)) return false;
      statements[owner].retire.run(new Date().toISOString(), id);
      return true;
    },

    /**
     * Limpeza da partida (depois da cópia e da Lixeira): arquivo sem linha e com mais de 1 hora sai, e .tmp/ esvazia.
     * Devolve quantos arquivos saíram.
     */
    cleanOrphans(now: Date): number {
      if (!existsSync(dir)) return 0;
      rmSync(tmpDir, { recursive: true, force: true });
      const known = new Set(storedNames.all().map((r) => r.stored_name));
      let removed = 0;
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile() || known.has(entry.name)) continue;
        const path = join(dir, entry.name);
        if (now.getTime() - statSync(path).mtimeMs > ORPHAN_AGE_MS) {
          rmSync(path, { force: true });
          removed += 1;
        }
      }
      return removed;
    },
  };
}

export type Attachments = ReturnType<typeof createAttachments>;

/** Junta o resumo do anexo a cada item da lista (null sem anexo). */
export const withAttachment = <T extends { id: number }>(
  items: T[],
  summaries: Map<number, AttachmentSummary>,
): (T & { attachment: AttachmentSummary | null })[] =>
  items.map((item) => ({ ...item, attachment: summaries.get(item.id) ?? null }));
