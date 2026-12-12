// Ticket 602 · Configuração de tela da Avaliação (textos de docs/design/M6.md, seção 5).
import { useId, useState } from "react";
import { AttachmentLine } from "./AttachmentField.tsx";
import type { RecordItem } from "./api.ts";
import { isoNumericDate } from "./format.ts";
import type { RecordKindUi } from "./records.ts";

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

/** "01/01/2026 a 30/06/2026", "desde 01/01/2026", "até 30/06/2026" ou null sem datas. */
export function periodText(item: RecordItem): string | null {
  const start = text(item.periodStart);
  const end = text(item.periodEnd);
  if (start && end) return `${isoNumericDate(start)} a ${isoNumericDate(end)}`;
  if (start) return `desde ${isoNumericDate(start)}`;
  if (end) return `até ${isoNumericDate(end)}`;
  return null;
}

/** Linha da lista: o ciclo abre e recolhe os textos completos; campo vazio não aparece. */
function AppraisalRow({ item }: { item: RecordItem }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const cycle = String(item.cycle ?? "");
  const grade = text(item.grade);
  const meta = [periodText(item), grade ? `Conceito: ${grade}` : null].filter(Boolean).join(" · ");
  const sections = [
    ["Resumo", text(item.summary)],
    ["Pontos fortes", text(item.strengths)],
    ["Pontos a melhorar", text(item.improvements)],
  ].filter((s): s is [string, string] => s[1] !== null);
  return (
    <>
      <button
        type="button"
        className="entry-title ap-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        {cycle}
      </button>
      {meta ? <span className="meta">{meta}</span> : null}
      <AttachmentLine item={item} plural="appraisals" label="Documento" title={cycle} />
      {!open && text(item.summary) ? <span className="ap-clamp">{text(item.summary)}</span> : null}
      <div id={panelId} hidden={!open}>
        {open
          ? sections.map(([label, value]) => (
              <div key={label} className="ap-sec">
                <h3 className="meta">{label}</h3>
                <p>{value}</p>
              </div>
            ))
          : null}
      </div>
    </>
  );
}

export const APPRAISAL_UI: RecordKindUi = {
  kind: "appraisal",
  plural: "appraisals",
  hash: "avaliacoes",
  singular: "Avaliação",
  pluralLabel: "Avaliações",
  article: "a",
  order: "da mais recente para a mais antiga",
  empty: "Nenhuma Avaliação ainda. Use Novo registro para guardar a primeira.",
  menuGroup: "crescimento",
  flat: true,
  saveLabel: "Salvar Avaliação",
  attachment: { legend: "Documento da Avaliação", label: "Documento", extra: false },
  duplicate: { field: "cycle", message: "Já existe uma Avaliação com este ciclo." },
  fields: [
    { name: "cycle", kind: "text", label: "Qual é o ciclo?", required: true, placeholder: "Ex.: Avaliação 2026-S1" },
    { name: "periodStart", kind: "date", label: "De" },
    { name: "periodEnd", kind: "date", label: "Até" },
    { name: "grade", kind: "text", label: "Nota ou conceito final", placeholder: "Ex.: Acima" },
    { name: "strengths", kind: "longtext", label: "Pontos fortes", rows: 3 },
    { name: "improvements", kind: "longtext", label: "Pontos a melhorar", rows: 3 },
    { name: "summary", kind: "longtext", label: "Resumo", rows: 3 },
  ],
  titleOf: (item: RecordItem) => String(item.cycle ?? ""),
  dateOf: () => null,
  renderRow: (item: RecordItem) => <AppraisalRow item={item} />,
};
