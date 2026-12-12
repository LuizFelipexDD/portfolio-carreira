// Ticket 604a (ADR 0010): a IA grava por 4 ferramentas genéricas. Só chama create/get/update/remove do core
// e o trash.restore, com a mesma validação da tela. Antes de cada gravação, uma cópia em <BACKUP_DIR>/ia/.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { isConflictError, isValidationError, type Portfolio } from "../core/index.ts";

export const WRITE_KINDS = ["delivery", "feedback", "course", "appraisal"] as const;
type WriteKind = (typeof WRITE_KINDS)[number];

export const WRITE_KIND_INVALID =
  "Tipo inválido. Use um destes: delivery (Entrega), feedback (Feedback), course (Curso), appraisal (Avaliação).";
export const BACKUP_FAILED =
  "Não consegui fazer a cópia de segurança antes de gravar, então não gravei nada. Confira se o sistema está ligado e se a pasta de cópias tem espaço.";
const SAY_FIRST = "Antes de gravar, diga ao usuário o que vai gravar. Antes de apagar, peça confirmação.";
const AI_BACKUP_EVERY_MS = 60 * 60_000;
const AI_BACKUPS_KEPT = 10;
const STAMP = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})(\d{2})(?:-\d+)?$/;

type Item = { id: number } & Record<string, unknown>;
type Entry = {
  label: string;
  /** Final do particípio: "a" (Entrega, Avaliação) ou "o" (Feedback, Curso). */
  g: "a" | "o";
  /** Campos que a IA pode mandar em data (anexo nunca: critério 8). */
  fields: readonly string[];
  api: (p: Portfolio) => {
    create(input: unknown): Item;
    get(id: number): Item | null;
    update(id: number, input: unknown): Item | null;
    remove(id: number): boolean;
  };
};

const ENTRIES: Record<WriteKind, Entry> = {
  delivery: {
    label: "Entrega",
    g: "a",
    fields: ["date", "title", "whatWasDone", "valueDelivered", "challenges", "howSolved", "competencies"],
    api: (p) => p.deliveries as unknown as ReturnType<Entry["api"]>,
  },
  feedback: {
    label: "Feedback",
    g: "o",
    fields: ["date", "said", "type", "giver", "context", "competencies"],
    api: (p) => p.feedbacks as unknown as ReturnType<Entry["api"]>,
  },
  course: {
    label: "Curso",
    g: "o",
    fields: ["name", "status", "institution", "completedOn", "hours", "learned", "competencies"],
    api: (p) => p.courses as unknown as ReturnType<Entry["api"]>,
  },
  appraisal: {
    label: "Avaliação",
    g: "a",
    fields: ["cycle", "periodStart", "periodEnd", "grade", "strengths", "improvements", "summary"],
    api: (p) => p.appraisals as unknown as ReturnType<Entry["api"]>,
  },
};

const text = (t: string) => [{ type: "text" as const, text: t }];
const fail = (t: string) => ({ isError: true, content: text(t) });
const notFound = (e: Entry, id: number) => fail(`Não achei ${e.label} ${id} (ou está na Lixeira).`);

/** Data da pasta AAAA-MM-DD_HHMMSS na hora local (mesma regra de stampOf). */
function stampTime(name: string): number | null {
  const m = STAMP.exec(name);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  return new Date(y, mo - 1, d, h, mi, s).getTime();
}

export type WriteOptions = { portfolio: Portfolio; backupDir?: string | undefined; now?: () => Date };

export function registerWriteTools(server: McpServer, { portfolio, backupDir, now = () => new Date() }: WriteOptions) {
  /** Cópia só da IA: se a mais nova em ia/ tem menos de 60 min, segue; senão faz uma (keep 10). false = falhou. */
  const ensureAiBackup = async (): Promise<boolean> => {
    if (!backupDir) return false;
    try {
      const iaDir = join(backupDir, "ia");
      const at = now();
      const times = existsSync(iaDir)
        ? readdirSync(iaDir, { withFileTypes: true })
            .filter((d) => d.isDirectory())
            .map((d) => stampTime(d.name))
            .filter((t): t is number => t !== null)
        : [];
      const newest = times.length > 0 ? Math.max(...times) : null;
      if (newest !== null && at.getTime() - newest < AI_BACKUP_EVERY_MS) return true;
      await portfolio.backup(iaDir, { now: at, keep: AI_BACKUPS_KEPT });
      return true;
    } catch {
      return false;
    }
  };

  /** Erro do core vira isError com a frase dele; outro erro sobe. */
  const guarded = async (run: () => ReturnType<typeof fail> | { content: ReturnType<typeof text> }) => {
    if (!(await ensureAiBackup())) return fail(BACKUP_FAILED);
    try {
      return run();
    } catch (error) {
      if (isValidationError(error) || isConflictError(error)) return fail(error.message);
      throw error;
    }
  };

  const kind = z
    .enum(WRITE_KINDS, { error: WRITE_KIND_INVALID })
    .describe("Tipo: delivery (Entrega), feedback (Feedback), course (Curso) ou appraisal (Avaliação).");
  const id = z
    .number({ error: "O id deve ser um número inteiro positivo, como o #id do list_items." })
    .int({ error: "O id deve ser um número inteiro positivo, como o #id do list_items." })
    .positive({ error: "O id deve ser um número inteiro positivo, como o #id do list_items." })
    .describe("O número do item, como aparece em #id no list_items.");
  const data = z
    .record(z.string(), z.unknown())
    .describe(
      "Campos do item. Entrega: date (AAAA-MM-DD), title, whatWasDone, valueDelivered, challenges, howSolved, competencies (lista de nomes). Feedback: date, said, type (praise|improvement), giver, context (one_on_one|appraisal|informal), competencies. Curso: name, status (in_progress|completed), institution, completedOn, hours, learned, competencies. Avaliação: cycle, periodStart, periodEnd, grade, strengths, improvements, summary.",
    );

  /** Campo que o tipo não tem é recusado, com a lista dos que ele tem. */
  const unknownFields = (e: Entry, d: Record<string, unknown>) => {
    const extra = Object.keys(d).filter((k) => !e.fields.includes(k));
    return extra.length === 0
      ? null
      : fail(`Campo desconhecido para ${e.label}: ${extra.join(", ")}. Campos aceitos: ${e.fields.join(", ")}.`);
  };

  server.registerTool(
    "create_item",
    {
      title: "Registrar um item no portfólio",
      description: `Registra uma Entrega, um Feedback, um Curso ou uma Avaliação, com as mesmas regras da tela. ${SAY_FIRST}`,
      inputSchema: { kind, data },
      annotations: { destructiveHint: false },
    },
    async ({ kind: k, data: d }) => {
      const e = ENTRIES[k];
      const bad = unknownFields(e, d);
      if (bad) return bad;
      return guarded(() => {
        const item = e.api(portfolio).create(d);
        return { structuredContent: { item }, content: text(`${e.label} #${item.id} registrad${e.g}.`) };
      });
    },
  );

  server.registerTool(
    "update_item",
    {
      title: "Editar um item do portfólio",
      description: `Edita só os campos enviados em data; o resto e as Competências ligadas ficam como estão (mande competencies só para trocar a lista). ${SAY_FIRST}`,
      inputSchema: { kind, id, data },
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    async ({ kind: k, id: itemId, data: d }) => {
      const e = ENTRIES[k];
      const bad = unknownFields(e, d);
      if (bad) return bad;
      const api = e.api(portfolio);
      const current = api.get(itemId);
      if (!current) return notFound(e, itemId);
      // Sobrepõe data ao que está gravado; ligações (competencies) só vão se vierem.
      const merged: Record<string, unknown> = {};
      for (const f of e.fields)
        if (f !== "competencies" && current[f] !== null && current[f] !== undefined) merged[f] = current[f];
      Object.assign(merged, d);
      return guarded(() => {
        const item = api.update(itemId, merged);
        if (!item) return notFound(e, itemId);
        return { structuredContent: { item }, content: text(`${e.label} #${item.id} editad${e.g}.`) };
      });
    },
  );

  server.registerTool(
    "delete_item",
    {
      title: "Apagar um item (vai para a Lixeira)",
      description: `Manda o item para a Lixeira; nada some de verdade e dá para desfazer com restore_item. ${SAY_FIRST}`,
      inputSchema: { kind, id },
      annotations: { destructiveHint: true },
    },
    async ({ kind: k, id: itemId }) => {
      const e = ENTRIES[k];
      if (!e.api(portfolio).get(itemId)) return notFound(e, itemId);
      return guarded(() =>
        e.api(portfolio).remove(itemId)
          ? {
              structuredContent: { kind: k, id: itemId },
              content: text(
                `${e.label} #${itemId} foi para a Lixeira. Para desfazer, use restore_item com kind "${k}" e id ${itemId}.`,
              ),
            }
          : notFound(e, itemId),
      );
    },
  );

  server.registerTool(
    "restore_item",
    {
      title: "Restaurar um item da Lixeira",
      description: `Tira da Lixeira um item apagado. ${SAY_FIRST}`,
      inputSchema: { kind, id },
      annotations: { destructiveHint: false },
    },
    async ({ kind: k, id: itemId }) => {
      const e = ENTRIES[k];
      if (!portfolio.trash.list().some((t) => t.kind === k && t.id === itemId))
        return fail(`Não achei ${e.label} ${itemId} na Lixeira.`);
      return guarded(() =>
        portfolio.trash.restore(k, itemId)
          ? { structuredContent: { kind: k, id: itemId }, content: text(`${e.label} #${itemId} restaurad${e.g}.`) }
          : fail(`Não achei ${e.label} ${itemId} na Lixeira.`),
      );
    },
  );
}
