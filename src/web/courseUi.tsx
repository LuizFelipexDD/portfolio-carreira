// Ticket 202 · Configuração de tela do Curso (textos do protótipo M2 e SYSTEM.md seção 9).

import { AttachmentLine } from "./AttachmentField.tsx";
import type { RecordItem } from "./api.ts";
import type { RecordKindUi } from "./records.ts";
import { TagChips } from "./TagField.tsx";

const STATUS_LABEL: Record<string, string> = { in_progress: "Em andamento", completed: "Concluído" };

export const COURSE_UI: RecordKindUi = {
  kind: "course",
  plural: "courses",
  hash: "cursos",
  singular: "Curso",
  pluralLabel: "Cursos",
  article: "o",
  order: "em andamento primeiro, depois do mais recente ao mais antigo",
  empty: "Nenhum Curso ainda. Use Novo registro para guardar o primeiro.",
  fields: [
    { name: "name", kind: "text", label: "Qual é o nome do Curso?", required: true },
    {
      name: "status",
      kind: "choice",
      label: "Situação",
      required: true,
      defaultValue: "in_progress",
      options: [
        { value: "in_progress", label: "Em andamento" },
        { value: "completed", label: "Concluído" },
      ],
    },
    { name: "completedOn", kind: "date", label: "Quando concluiu?", when: (v) => v.status === "completed" },
    { name: "institution", kind: "text", label: "Instituição", extra: true, placeholder: "Ex.: Alura" },
    { name: "hours", kind: "number", label: "Carga horária (horas)", extra: true, placeholder: "Ex.: 40" },
    { name: "learned", kind: "longtext", label: "O que aprendi", extra: true, rows: 3 },
    { name: "competencies", kind: "tags", label: "Competências", extra: true },
  ],
  titleOf: (item: RecordItem) => String(item.name ?? ""),
  dateOf: (item: RecordItem) => (typeof item.completedOn === "string" ? item.completedOn : null),
  groupOf: (item: RecordItem) => (item.status === "completed" ? "Concluídos" : "Em andamento"),
  noDate: "—",
  attachment: { legend: "Certificado", label: "Certificado", extra: false },
  renderRow: (item: RecordItem) => {
    const meta = [item.institution ? String(item.institution) : null, item.hours ? `${item.hours} h` : null]
      .filter(Boolean)
      .join(" · ");
    return (
      <>
        <span className="entry-title">{String(item.name ?? "")}</span>
        <span className={item.status === "completed" ? "tag" : "tag tag-imp"}>{STATUS_LABEL[String(item.status)]}</span>
        {meta ? <span className="meta">{meta}</span> : null}
        {item.learned ? <span className="meta">Aprendi: {String(item.learned)}</span> : null}
        <TagChips names={item.competencies} />
        <AttachmentLine item={item} plural="courses" label="Certificado" title={String(item.name ?? "")} />
      </>
    );
  },
};
