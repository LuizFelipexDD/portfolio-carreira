// Ticket 601a · Configuração de tela da Competência (docs/design/M6.md §2). O nome é link para o detalhe.
import { useEffect, useRef } from "react";
import type { RecordItem } from "./api.ts";
import type { RecordKindUi } from "./records.ts";

export const TYPE_LABEL: Record<string, string> = { technical: "Técnica", behavioral: "Comportamental" };

/** Nível sempre em texto; vazio é "sem nível" (nunca 0 nem traço). */
export function levelsText(item: Record<string, unknown>): string {
  const one = (label: string, v: unknown) => (typeof v === "number" ? `${label} ${v} de 5` : `${label}: sem nível`);
  return `${one("Atual", item.currentLevel)} · ${one("Desejado", item.targetLevel)}`;
}

/** Id da Competência cujo nome recebe o foco ao voltar do detalhe ("← Competências"). */
let focusOnReturn: number | null = null;
export const returnFocusTo = (id: number) => {
  focusOnReturn = id;
};

const LEVELS = ["1", "2", "3", "4", "5"].map((v) => ({ value: v, label: v }));

function CompetencyName({ item }: { item: RecordItem }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (focusOnReturn === item.id) {
      focusOnReturn = null;
      ref.current?.focus();
    }
  }, [item.id]);
  return (
    <a ref={ref} className="comp-name entry-title" href={`#competencias/${item.id}`}>
      {String(item.name ?? "")}
    </a>
  );
}

export const COMPETENCY_UI: RecordKindUi = {
  kind: "competency",
  plural: "competencies",
  hash: "competencias",
  singular: "Competência",
  pluralLabel: "Competências",
  article: "a",
  order: "em ordem alfabética",
  empty: "Nenhuma Competência ainda. Use Novo registro para guardar a primeira.",
  menuGroup: "crescimento",
  flat: true,
  fields: [
    { name: "name", kind: "text", label: "Qual é o nome da Competência?", required: true },
    {
      name: "type",
      kind: "choice",
      label: "Tipo",
      required: true,
      defaultValue: "technical",
      options: [
        { value: "technical", label: "Técnica" },
        { value: "behavioral", label: "Comportamental" },
      ],
    },
    { name: "currentLevel", kind: "choice", label: "Nível atual", options: LEVELS, numeric: true, className: "lvl" },
    { name: "targetLevel", kind: "choice", label: "Nível desejado", options: LEVELS, numeric: true, className: "lvl" },
  ],
  titleOf: (item: RecordItem) => String(item.name ?? ""),
  dateOf: () => null,
  renderRow: (item: RecordItem) => (
    <>
      <CompetencyName item={item} />
      <span className="tag">{TYPE_LABEL[String(item.type)]}</span>
      <span className="meta">{levelsText(item)}</span>
    </>
  ),
};
