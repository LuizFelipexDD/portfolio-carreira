// Ticket 803 · "Copiar como texto" (docs/design/M8.md §4): função pura da tela, testada com Vitest (docs/specs/M8.md).
// Texto simples: o período, depois os grupos na ordem da tela, um item por linha com hífen. Grupo vazio fica de fora.
// Período, motivo e contas vêm do core; aqui só se monta o texto.
import type { Prepare, PrepareFeedback } from "./api.ts";
import { conversationLine, isoNumericDate } from "./format.ts";

const FB_CONTEXT: Record<string, string> = { one_on_one: "1:1", appraisal: "Avaliação", informal: "Informal" };
const TERM_NAME: Record<string, string> = { short: "Curto prazo", medium: "Médio prazo", long: "Longo prazo" };

/** Uma linha só: quebras e espaços repetidos viram um espaço (um item por linha). */
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
const join = (parts: (string | null | undefined)[]) => parts.filter((p): p is string => Boolean(p)).join(" · ");

/** O motivo do período, tirado da frase do core: "De … a …, desde a Avaliação X." → "desde a Avaliação X". */
function reasonOf(period: Prepare["period"]): string {
  const prefix = `${period.range}, `;
  return period.label.startsWith(prefix) ? period.label.slice(prefix.length).replace(/\.$/, "") : "";
}

function feedbackLine(f: PrepareFeedback): string {
  const line = conversationLine(f.context ? FB_CONTEXT[f.context] : undefined, f.giver);
  return `- ${join([isoNumericDate(f.date), f.title ? oneLine(f.title) : null, line])}: "${oneLine(f.said)}"`;
}

export function prepareText(data: Prepare): string {
  const { period } = data;
  const reason = reasonOf(period);
  const head = `Preparar 1:1 · de ${isoNumericDate(period.from)} a ${isoNumericDate(period.to)}${reason ? ` (${reason})` : ""}`;

  const groups: [string, string[]][] = [
    [
      "Entregas",
      data.deliveries.map((d) => {
        const metrics = (d.resultMetric ?? "").split(/\r?\n/).map(oneLine).filter(Boolean);
        const base = join([
          isoNumericDate(d.date),
          oneLine(d.title),
          d.result ? `Resultado: ${oneLine(d.result)}` : null,
        ]);
        return `- ${base}${metrics.length > 0 ? ` (${metrics.join("; ")})` : ""}`;
      }),
    ],
    ["Elogios", data.praises.map(feedbackLine)],
    ["Pontos de melhoria", data.improvements.map(feedbackLine)],
    [
      "Cursos concluídos",
      data.courses.map(
        (c) =>
          `- ${join([isoNumericDate(c.completedOn), oneLine(c.name), c.institution ? oneLine(c.institution) : null])}`,
      ),
    ],
    [
      "Ações feitas",
      data.actions.map(
        (a) =>
          `- ${join([isoNumericDate(a.doneOn), oneLine(a.title), `Objetivo: ${oneLine(a.goalText)}`, TERM_NAME[a.term]])}`,
      ),
    ],
  ];

  const body = groups
    .filter(([, lines]) => lines.length > 0)
    .map(([title, lines]) => [`${title} (${lines.length})`, ...lines].join("\n"));
  return [head, "", ...body].join("\n").trimEnd();
}
