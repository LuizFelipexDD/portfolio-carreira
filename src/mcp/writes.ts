// Tickets 604a e 604b (ADR 0010): a IA grava por 4 ferramentas genéricas, nos 8 tipos. Só chama create/get/update/remove do core
// e o trash.restore, com a mesma validação da tela. Antes de cada gravação, uma cópia em <BACKUP_DIR>/ia/.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { isConflictError, isValidationError, type Portfolio } from "../core/index.ts";
import { restoredOutcomeText } from "../core/outcome-merge.ts";

export const WRITE_KINDS = [
  "delivery",
  "feedback",
  "course",
  "appraisal",
  "outcome",
  "competency",
  "pdi_goal",
  "pdi_action",
] as const;
type WriteKind = (typeof WRITE_KINDS)[number];

export const WRITE_KIND_INVALID =
  "Tipo inválido. Use um destes: delivery (Entrega), feedback (Feedback), course (Curso), appraisal (Avaliação), competency (Competência), pdi_goal (Objetivo do PDI), pdi_action (Ação do PDI).";
/** 702 (ADR 0011): o Resultado mora na Entrega. Recusado antes de qualquer cópia; só restore_item segue (funde). */
export const OUTCOME_REFUSAL = "Resultado agora faz parte da Entrega. Use kind delivery com result e metric.";
export const DATA_NOT_OBJECT =
  'O campo data deve ser um objeto com os campos do item, por exemplo {"title": "Entreguei o painel"}. Nada foi gravado.';
export const UNEXPECTED_FAILURE =
  "Não consegui concluir por um erro inesperado do sistema. Tente de novo; se repetir, confira se o sistema está ligado.";
export const BACKUP_FAILED =
  "Não consegui fazer a cópia de segurança antes de gravar, então não gravei nada. Confira se o sistema está ligado e se a pasta de cópias tem espaço.";
export const GOAL_TERM_FIXED =
  "O prazo de um Objetivo não muda depois de criado, então não alterei nada. Para outro prazo, crie um Objetivo novo nesse prazo.";
const SAY_FIRST = "Antes de gravar, diga ao usuário o que vai gravar. Antes de apagar, peça confirmação.";
const AI_BACKUP_EVERY_MS = 60 * 60_000;
const AI_BACKUPS_KEPT = 10;
const STAMP = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})(\d{2})(?:-\d+)?$/;

type Item = { id: number } & Record<string, unknown>;
type Entry = {
  label: string;
  /** Final do particípio: "a" (Entrega, Avaliação, Competência, Ação) ou "o" (Feedback, Curso, Resultado, Objetivo). */
  g: "a" | "o";
  /** Campos que a IA pode mandar em data (anexo nunca: critério 8). */
  fields: readonly string[];
  /** 702: troca os nomes da IA pelos do core (metric → resultMetric na Entrega). */
  toCore?: (d: Record<string, unknown>) => Record<string, unknown>;
  /** 604b: como juntar o que está gravado com o que veio (padrão: campos não nulos gravados + data). */
  merge?: (current: Item, d: Record<string, unknown>) => Record<string, unknown>;
  api: (p: Portfolio) => {
    create(input: unknown): Item;
    get(id: number): Item | null;
    update(id: number, input: unknown): Item | null;
    remove(id: number): boolean;
  };
};

/** 702: a IA usa metric; o core e a tela usam resultMetric. */
const metricToCore = ({ metric, ...rest }: Record<string, unknown>) =>
  metric === undefined ? rest : { ...rest, resultMetric: metric };

const ENTRIES: Record<Exclude<WriteKind, "outcome">, Entry> = {
  delivery: {
    label: "Entrega",
    g: "a",
    fields: [
      "date",
      "title",
      "whatWasDone",
      "valueDelivered",
      "challenges",
      "howSolved",
      "result",
      "metric",
      "competencies",
    ],
    toCore: metricToCore,
    api: (p) => p.deliveries as unknown as ReturnType<Entry["api"]>,
  },
  feedback: {
    label: "Feedback",
    g: "o",
    fields: ["date", "said", "type", "title", "giver", "context", "competencies"],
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
  competency: {
    label: "Competência",
    g: "a",
    fields: ["name", "type", "currentLevel", "targetLevel"],
    api: (p) => p.competencies as unknown as ReturnType<Entry["api"]>,
  },
  pdi_goal: {
    label: "Objetivo",
    g: "o",
    fields: ["term", "text"],
    // O core troca só o texto; o prazo nunca muda na edição.
    merge: (current, d) => ({ text: d.text === undefined ? current.text : d.text }),
    api: (p) => p.pdi.goals as unknown as ReturnType<Entry["api"]>,
  },
  pdi_action: {
    label: "Ação",
    g: "a",
    fields: ["goalId", "title", "dueDate", "status", "competencyId"],
    // O core já edita só o que veio: sem competencyId, a ligação fica.
    merge: (_current, d) => d,
    api: (p) => p.pdi.actions as unknown as ReturnType<Entry["api"]>,
  },
};

function pick(item: Item, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (item[k] !== null && item[k] !== undefined) out[k] = item[k];
  return out;
}

const asData = (d: unknown): Record<string, unknown> | null =>
  d !== null && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : null;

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

  /** Erro do core vira isError com a frase dele; outro erro vira frase curta em português (detalhe só no stderr). */
  /** Falha que não é do core: frase curta em português, detalhe só no stderr. */
  const unexpected = (error: unknown) => {
    console.error("[mcp] falha inesperada:", error);
    return fail(UNEXPECTED_FAILURE);
  };
  /** Leitura feita antes de gravar: mesmo tratamento de erro da gravação. */
  const safeRead = <T>(read: () => T): { ok: T } | { failed: ReturnType<typeof fail> } => {
    try {
      return { ok: read() };
    } catch (error) {
      return { failed: unexpected(error) };
    }
  };

  const guarded = async (run: () => ReturnType<typeof fail> | { content: ReturnType<typeof text> }) => {
    if (!(await ensureAiBackup())) return fail(BACKUP_FAILED);
    try {
      return run();
    } catch (error) {
      if (isValidationError(error) || isConflictError(error)) return fail(error.message);
      return unexpected(error);
    }
  };

  const kind = z
    .enum(WRITE_KINDS, { error: WRITE_KIND_INVALID })
    .describe(
      "Tipo: delivery (Entrega), feedback (Feedback), course (Curso), appraisal (Avaliação), competency (Competência), pdi_goal (Objetivo do PDI) ou pdi_action (Ação do PDI). outcome só no restore_item (o Resultado restaurado entra na Entrega).",
    );
  const id = z
    .number({ error: "O id deve ser um número inteiro positivo, como o #id do list_items." })
    .int({ error: "O id deve ser um número inteiro positivo, como o #id do list_items." })
    .positive({ error: "O id deve ser um número inteiro positivo, como o #id do list_items." })
    .describe("O número do item, como aparece em #id no list_items.");
  // Validado no handler (asData), para a frase de erro sair em português.
  const data = z
    .unknown()
    .optional()
    .describe(
      "Objeto com os campos do item. Entrega: date (AAAA-MM-DD), title, whatWasDone, valueDelivered, challenges, howSolved, result (o resultado, até 5000 letras), metric (número ou métrica, até 200 letras), competencies (lista de nomes). Feedback: date, said, type (praise|improvement), title (título opcional, até 120 letras), giver, context (one_on_one|appraisal|informal), competencies. Curso: name, status (in_progress|completed), institution, completedOn, hours, learned, competencies. Avaliação: cycle, periodStart, periodEnd, grade, strengths, improvements, summary. Competência: name, type (technical|behavioral), currentLevel e targetLevel (1 a 5). Objetivo do PDI: term (short|medium|long, não muda depois), text. Ação do PDI: goalId (#id do Objetivo, do mesmo prazo), title, dueDate (AAAA-MM-DD), status (todo|doing|done), competencyId (#id da Competência ou null). Na edição, null limpa um campo e o que não vier fica como está.",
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
      description: `Registra uma Entrega, um Feedback, um Curso, uma Avaliação, uma Competência (name, type, currentLevel, targetLevel), um Objetivo do PDI (term, text) ou uma Ação do PDI (goalId, title, dueDate, competencyId), com as mesmas regras da tela. ${SAY_FIRST}`,
      inputSchema: { kind, data },
      annotations: { destructiveHint: false },
    },
    async ({ kind: k, data: raw }) => {
      if (k === "outcome") return fail(OUTCOME_REFUSAL);
      const e = ENTRIES[k];
      const d = asData(raw);
      if (!d) return fail(DATA_NOT_OBJECT);
      const bad = unknownFields(e, d);
      if (bad) return bad;
      return guarded(() => {
        const item = e.api(portfolio).create(e.toCore ? e.toCore(d) : d);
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
    async ({ kind: k, id: itemId, data: raw }) => {
      if (k === "outcome") return fail(OUTCOME_REFUSAL);
      const e = ENTRIES[k];
      const d = asData(raw);
      if (!d) return fail(DATA_NOT_OBJECT);
      const bad = unknownFields(e, d);
      if (bad) return bad;
      const api = e.api(portfolio);
      const read = safeRead(() => api.get(itemId));
      if ("failed" in read) return read.failed;
      const current = read.ok;
      if (!current) return notFound(e, itemId);
      if (k === "pdi_goal" && d.term !== undefined && d.term !== current.term) return fail(GOAL_TERM_FIXED);
      // Sobrepõe data ao que está gravado; ligações (competencies) só vão se vierem.
      const merged = e.merge
        ? e.merge(current, d)
        : {
            ...pick(
              current,
              e.fields.filter((f) => f !== "competencies"),
            ),
            ...d,
          };
      return guarded(() => {
        const item = api.update(itemId, e.toCore ? e.toCore(merged) : merged);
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
      if (k === "outcome") return fail(OUTCOME_REFUSAL);
      const e = ENTRIES[k];
      const read = safeRead(() => e.api(portfolio).get(itemId));
      if ("failed" in read) return read.failed;
      if (!read.ok) return notFound(e, itemId);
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
      description: `Tira da Lixeira um item apagado. Um Resultado antigo (kind outcome) volta já dentro da Entrega ligada a ele. ${SAY_FIRST}`,
      inputSchema: { kind, id },
      annotations: { destructiveHint: false },
    },
    async ({ kind: k, id: itemId }) => {
      const e = k === "outcome" ? { label: "Resultado", g: "o" } : ENTRIES[k];
      const read = safeRead(() => portfolio.trash.list().some((t) => t.kind === k && t.id === itemId));
      if ("failed" in read) return read.failed;
      if (!read.ok) return fail(`Não achei ${e.label} ${itemId} na Lixeira.`);
      if (k === "outcome")
        return guarded(() => {
          const merged = portfolio.trash.restoreOutcome(itemId);
          if (!merged) return fail(`Não achei Resultado ${itemId} na Lixeira.`);
          return {
            structuredContent: {
              kind: k,
              id: itemId,
              deliveryTitles: merged.deliveryTitles,
              deliveries: merged.deliveries,
            },
            content: text(`Resultado #${itemId} restaurado: ${restoredOutcomeText(merged)}`),
          };
        });
      return guarded(() =>
        portfolio.trash.restore(k, itemId)
          ? { structuredContent: { kind: k, id: itemId }, content: text(`${e.label} #${itemId} restaurad${e.g}.`) }
          : fail(`Não achei ${e.label} ${itemId} na Lixeira.`),
      );
    },
  );
}
