// Adaptador MCP (ADR 0004): fino, recebe o Portfólio já aberto e só traduz para o protocolo.
// Quem abre e fecha a pasta de dados é o main.ts (ou o teste).
// Ticket 404 (ARCHITECTURE regra 10): list_items lê 5 tipos por uma tabela kind → { listar, texto, item }.
// Só chama list/get do core; a Lixeira fica escondida pelo próprio core.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { isValidationError, type Portfolio, parseYear } from "../core/index.ts";

export const KINDS = ["delivery", "feedback", "course", "outcome", "pdi"] as const;
type Kind = (typeof KINDS)[number];

export const KIND_INVALID =
  "Tipo inválido. Use um destes: delivery (Entregas), feedback (Feedbacks), course (Cursos), outcome (Resultados), pdi (PDI).";
export const YEAR_NOT_ALLOWED = "O filtro de ano vale só para Entregas, Feedbacks e Resultados.";
export const MAX_ITEMS = 100;
export const MAX_CHARS = 30_000;
const NO_GOAL_TEXT = "Sem objetivo definido";
const NONE = "não informado";

const FEEDBACK_TYPE: Record<string, string> = { praise: "Elogio", improvement: "Ponto de melhoria" };
const FEEDBACK_CONTEXT: Record<string, string> = { one_on_one: "1:1", appraisal: "Avaliação", informal: "Informal" };
const TERM_NAME: Record<string, string> = { short: "Curto prazo", medium: "Médio prazo", long: "Longo prazo" };
const ACTION_STATUS: Record<string, string> = { todo: "A fazer", doing: "Em andamento", done: "Feita" };

const orNone = (v: string | number | null | undefined): string =>
  v === null || v === undefined || v === "" ? NONE : String(v);

type ListKind = {
  /** Nome no plural para o texto ("Feedbacks"). */
  plural: string;
  /** Texto de lista vazia e cabeçalho (Entregas mantêm o texto do ticket 002). */
  empty: (scope: string) => string;
  header: (n: number, scope: string) => string;
  yearFilter: boolean;
  list: (p: Portfolio, year?: number) => Record<string, unknown>[];
  line: (item: Record<string, unknown>) => string;
};

// biome-ignore lint/suspicious/noExplicitAny: cada entrada conhece o próprio formato; o handler é genérico.
type Any = any;

const inYear = (year?: number) => (item: { date: string }) =>
  year === undefined || item.date.slice(0, 4) === String(year);

const LIST_KINDS: Record<Exclude<Kind, "pdi">, ListKind> = {
  delivery: {
    plural: "Entregas",
    empty: (s) => `Nenhuma Entrega registrada${s}.`,
    header: (n, s) => (n === 1 ? `1 Entrega${s}:` : `${n} Entregas${s}, da mais recente para a mais antiga:`),
    yearFilter: true,
    list: (p, year) =>
      p.deliveries.list(year === undefined ? {} : { year }).map(({ id, date, title }) => ({ id, date, title })),
    line: (i: Any) => `- ${i.date} · ${i.title}`,
  },
  feedback: {
    plural: "Feedbacks",
    empty: (s) => `Nenhum Feedback registrado${s}.`,
    header: (n, s) => (n === 1 ? `1 Feedback${s}:` : `${n} Feedbacks${s}, do mais recente para o mais antigo:`),
    yearFilter: true,
    list: (p, year) =>
      p.feedbacks
        .list()
        .filter(inYear(year))
        .map(({ id, date, giver, context, type, said }) => ({ id, date, giver, context, type, said })),
    line: (i: Any) =>
      `- ${i.date} · ${FEEDBACK_TYPE[i.type] ?? i.type} · de ${orNone(i.giver)} · ${
        i.context ? (FEEDBACK_CONTEXT[i.context] ?? i.context) : NONE
      } · ${i.said}`,
  },
  course: {
    plural: "Cursos",
    empty: () => "Nenhum Curso registrado.",
    header: (n) => (n === 1 ? "1 Curso:" : `${n} Cursos, os em andamento primeiro:`),
    yearFilter: false,
    list: (p) =>
      p.courses.list().map(({ id, name, institution, status, completedOn, hours, learned }) => ({
        id,
        name,
        institution,
        status,
        completedOn,
        hours,
        learned,
      })),
    line: (i: Any) =>
      `- ${i.name} · ${orNone(i.institution)} · ${
        i.status === "completed" ? `Concluído em ${orNone(i.completedOn)}` : "Em andamento"
      } · ${i.hours === null || i.hours === undefined ? NONE : `${i.hours} h`} · Aprendi: ${orNone(i.learned)}`,
  },
  outcome: {
    plural: "Resultados",
    empty: (s) => `Nenhum Resultado registrado${s}.`,
    header: (n, s) => (n === 1 ? `1 Resultado${s}:` : `${n} Resultados${s}, do mais recente para o mais antigo:`),
    yearFilter: true,
    list: (p, year) =>
      p.outcomes
        .list()
        .filter(inYear(year))
        .map(({ id, date, description, metric, deliveries }) => ({
          id,
          date,
          description,
          metric,
          deliveries: deliveries.map(({ id, date, title }) => ({ id, date, title })),
        })),
    line: (i: Any) =>
      `- ${i.date} · ${i.description} · Métrica: ${orNone(i.metric)} · Entregas: ${
        i.deliveries.length === 0 ? "nenhuma" : i.deliveries.map((d: Any) => d.title).join("; ")
      }`,
  },
};

const errorResult = (text: string) => ({ isError: true, content: [{ type: "text" as const, text }] });

/** Corta em MAX_ITEMS itens ou MAX_CHARS caracteres, sem partir um item. */
function listResult(kind: ListKind, items: Record<string, unknown>[], year?: number) {
  const scope = year === undefined ? "" : ` em ${year}`;
  if (items.length === 0)
    return {
      structuredContent: { items, total: 0, truncated: false },
      content: [{ type: "text" as const, text: kind.empty(scope) }],
    };
  const header = kind.header(items.length, scope);
  const lines: string[] = [];
  let size = header.length;
  for (const item of items) {
    if (lines.length >= MAX_ITEMS) break;
    const line = kind.line(item);
    if (size + 1 + line.length > MAX_CHARS - 200) break; // folga para a frase final
    lines.push(line);
    size += 1 + line.length;
  }
  const truncated = lines.length < items.length;
  const text = [header, ...lines];
  if (truncated)
    text.push(`Mostrando ${lines.length} de ${items.length}, do mais recente. Use 'year' para ver um ano.`);
  return {
    structuredContent: { items: items.slice(0, lines.length), total: items.length, truncated },
    content: [{ type: "text" as const, text: text.join("\n") }],
  };
}

function pdiResult(p: Portfolio) {
  const blocks = p.pdi.get().blocks.map((b) => ({
    term: b.term,
    goals: b.goals.map((g) => ({
      id: g.id,
      text: g.text.trim() === "" ? NO_GOAL_TEXT : g.text,
      actions: g.actions.map(({ id, title, dueDate, status, overdue }) => ({ id, title, dueDate, status, overdue })),
    })),
  }));
  const lines: string[] = ["PDI por prazo:"];
  for (const b of blocks) {
    lines.push(`${TERM_NAME[b.term] ?? b.term}:`);
    if (b.goals.length === 0) lines.push("  Nenhum Objetivo.");
    for (const g of b.goals) {
      lines.push(`Objetivo: ${g.text}`);
      if (g.actions.length === 0) lines.push("  - Nenhuma Ação.");
      for (const a of g.actions)
        lines.push(
          `  - ${a.title} · ${a.dueDate ? `prazo ${a.dueDate}` : "sem prazo"} · ${ACTION_STATUS[a.status] ?? a.status}${
            a.overdue ? " · ATRASADA" : ""
          }`,
        );
    }
  }
  return { structuredContent: { blocks }, content: [{ type: "text" as const, text: lines.join("\n") }] };
}

export function createMcpServer({ portfolio }: { portfolio: Portfolio }): McpServer {
  const server = new McpServer({ name: "portfolio", version: "0.2.0" });

  server.registerTool(
    "list_items",
    {
      title: "Listar itens do portfólio",
      description:
        "Lê (só leitura) o Portfólio de Carreira do usuário. Tipos: 'delivery' (Entregas), 'feedback' (Feedbacks recebidos), 'course' (Cursos: em andamento primeiro), 'outcome' (Resultados, com as Entregas ligadas) e 'pdi' (PDI por prazo, com Objetivos e Ações). Listas vêm da mais recente para a mais antiga; itens na Lixeira não aparecem. 'year' filtra Entregas, Feedbacks e Resultados. Listas longas vêm cortadas (truncated: true, total).",
      inputSchema: {
        kind: z
          .enum(KINDS, { error: KIND_INVALID })
          .describe("Tipo de item: delivery, feedback, course, outcome ou pdi."),
        year: z
          .number()
          .int()
          .optional()
          .describe("Ano com 4 dígitos, por exemplo 2026. Vale para delivery, feedback e outcome."),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ kind, year }) => {
      if (!KINDS.includes(kind)) return errorResult(KIND_INVALID);
      if (year !== undefined && (kind === "course" || kind === "pdi")) return errorResult(YEAR_NOT_ALLOWED);
      let checkedYear: number | undefined;
      try {
        checkedYear = year === undefined ? undefined : parseYear(year);
      } catch (error) {
        if (isValidationError(error)) return errorResult(error.message);
        throw error;
      }
      if (kind === "pdi") return pdiResult(portfolio);
      const entry = LIST_KINDS[kind];
      return listResult(entry, entry.list(portfolio, checkedYear), checkedYear);
    },
  );

  return server;
}
