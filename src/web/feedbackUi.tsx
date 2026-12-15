// Ticket 201 · Configuração de tela do Feedback (textos do protótipo M2 e SYSTEM.md seção 9).
import type { ReactNode } from "react";
import type { RecordItem } from "./api.ts";
import { conversationLine } from "./format.ts";
import type { RecordKindUi } from "./records.ts";
import { TagChips } from "./TagField.tsx";

const TYPE_LABEL: Record<string, string> = { praise: "Elogio", improvement: "Ponto de melhoria" };
const CONTEXT_LABEL: Record<string, string> = { one_on_one: "1:1", appraisal: "Avaliação", informal: "Informal" };
const lineOf = (item: RecordItem) =>
  conversationLine(
    item.context ? CONTEXT_LABEL[String(item.context)] : undefined,
    item.giver ? String(item.giver) : null,
  );

export const FEEDBACK_UI: RecordKindUi = {
  kind: "feedback",
  plural: "feedbacks",
  hash: "feedbacks",
  singular: "Feedback",
  pluralLabel: "Feedbacks",
  article: "o",
  order: "da mais recente para a mais antiga",
  empty: "Nenhum Feedback ainda. Use Novo registro para guardar o primeiro.",
  fields: [
    // 705: ordem pedida pelo usuário: Título, o que disseram, tipo e data; o resto depois.
    { name: "title", kind: "text", label: "Título", placeholder: "Ex.: Retro do trimestre" },
    { name: "said", kind: "longtext", label: "O que disseram?", required: true, rows: 4 },
    {
      name: "type",
      kind: "choice",
      label: "Foi um Elogio ou um Ponto de melhoria?",
      defaultValue: "praise",
      options: [
        { value: "praise", label: "Elogio" },
        { value: "improvement", label: "Ponto de melhoria" },
      ],
    },
    { name: "date", kind: "date", label: "Quando?", required: true, defaultToday: true },
    { name: "giver", kind: "text", label: "De quem?", extra: true, placeholder: "Ex.: minha gestora" },
    {
      name: "context",
      kind: "choice",
      label: "Em que momento?",
      extra: true,
      options: [
        { value: "one_on_one", label: "1:1" },
        { value: "appraisal", label: "Avaliação" },
        { value: "informal", label: "Informal" },
      ],
    },
    { name: "competencies", kind: "tags", label: "Competências", extra: true },
  ],
  titleOf: (item: RecordItem) => String(item.said ?? ""),
  dateOf: (item: RecordItem) => (typeof item.date === "string" ? item.date : null),
  // 706: ordem pedida pelo usuário, no HTML: tipo, título, conversa (704), data; depois o dito e as Competências.
  dateInRow: true,
  renderRow: (item: RecordItem, day?: ReactNode) => (
    <>
      <span className={item.type === "improvement" ? "tag tag-imp" : "tag"}>{TYPE_LABEL[String(item.type)]}</span>
      {item.title ? <span className="entry-title">{String(item.title)}</span> : null}
      {lineOf(item) ? <span className="meta">{lineOf(item)}</span> : null}
      {day}
      <span className={item.title ? "quote" : "entry-title quote"}>“{String(item.said ?? "")}”</span>
      <TagChips names={item.competencies} />
    </>
  ),
};
