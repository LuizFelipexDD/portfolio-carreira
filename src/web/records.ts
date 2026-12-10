// Base de tela dos tipos simples (ticket 201, R3): a lista e a gaveta são guiadas por esta configuração.
// Feedback agora; Curso (202) e Resultado (203) só acrescentam uma configuração em RECORD_KINDS.
import type { ReactNode } from "react";
import type { RecordItem } from "./api.ts";

export type FieldValue = string | null;
export type FieldValues = Record<string, FieldValue>;

type BaseField = {
  name: string;
  /** Pergunta acima do campo (SYSTEM.md seção 9). */
  label: string;
  required?: boolean;
  /** Fica dentro de "Quer contar mais?". */
  extra?: boolean;
  /** Texto de ajuda visível abaixo do campo. */
  help?: string;
};

export type FieldSpec =
  | (BaseField & { kind: "text"; placeholder?: string })
  | (BaseField & { kind: "longtext"; rows?: number; placeholder?: string })
  | (BaseField & { kind: "date"; defaultToday?: boolean })
  | (BaseField & { kind: "number"; placeholder?: string })
  | (BaseField & {
      kind: "choice";
      options: readonly { value: string; label: string }[];
      /** Sempre uma opção ativa (com esta padrão) ou opcional: tocar de novo na ativa limpa a escolha. */
      defaultValue?: string;
    });

export type RecordKindUi = {
  /** Tipo na Lixeira e no core (ex.: "feedback"). */
  kind: string;
  /** Rota /api/<plural> e hash da tela (#<hash>). */
  plural: string;
  hash: string;
  /** "Feedback" · "Feedbacks" · artigo "o" (confirmação "Apagar o Feedback?"). */
  singular: string;
  pluralLabel: string;
  article: "o" | "a";
  fields: readonly FieldSpec[];
  /** Texto que identifica o item: nomes acessíveis de Editar/Apagar e a confirmação. */
  titleOf: (item: RecordItem) => string;
  /** Data do agrupamento por mês (null: sem data). */
  dateOf: (item: RecordItem) => string | null;
  /** Conteúdo da linha da lista (ao lado do dia). */
  renderRow: (item: RecordItem) => ReactNode;
  /** "Nenhum Feedback ainda. Use + Registrar para guardar o primeiro." */
  empty: string;
  /** "da mais recente para a mais antiga" */
  order: string;
};

/** Valores do formulário em branco (ou do item, ao editar). */
export function initialValues(fields: readonly FieldSpec[], item: RecordItem | null, today: string): FieldValues {
  const values: FieldValues = {};
  for (const field of fields) {
    const current = item?.[field.name];
    if (item) values[field.name] = current === null || current === undefined ? null : String(current);
    else if (field.kind === "date" && field.defaultToday) values[field.name] = today;
    else if (field.kind === "choice") values[field.name] = field.defaultValue ?? null;
    else values[field.name] = null;
  }
  return values;
}

/** Corpo enviado à API: texto como veio (o core apara e valida), número como número, vazio como null. */
export function payloadOf(fields: readonly FieldSpec[], values: FieldValues): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.name] ?? null;
    if (field.kind === "number") body[field.name] = value === null || value.trim() === "" ? null : Number(value);
    else if (field.kind === "date") body[field.name] = value ?? "";
    else body[field.name] = value;
  }
  return body;
}

const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

/** "novembro de 2026" a partir de AAAA-MM-DD (sem mudar o mês por causa do fuso). */
export const monthOf = (iso: string) => monthName.format(new Date(`${iso.slice(0, 7)}-01T00:00:00Z`));

/** "05/11" a partir de AAAA-MM-DD. */
export const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
