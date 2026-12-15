// Base de tela dos tipos simples (ticket 201, R3): a lista e a gaveta são guiadas por esta configuração.
// Feedback agora; Curso (202) e Resultado (203) só acrescentam uma configuração em RECORD_KINDS.
import type { ReactNode } from "react";
import type { RecordItem } from "./api.ts";
import { tagsOf, tagValueOf } from "./TagField.tsx";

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
  /** Só aparece (e só vai à API) quando der true, ex.: "Quando concluiu?" só com Concluído (ticket 202). */
  when?: (values: FieldValues) => boolean;
};

export type FieldSpec =
  | (BaseField & { kind: "text"; placeholder?: string })
  | (BaseField & { kind: "longtext"; rows?: number; placeholder?: string })
  | (BaseField & { kind: "date"; defaultToday?: boolean })
  | (BaseField & { kind: "number"; placeholder?: string })
  /** Escolha múltipla de Entregas ativas (ticket 203). Valor: ids separados por vírgula; vai à API como number[]. */
  | (BaseField & { kind: "deliveries"; from: string })
  /** 601b: etiquetas de Competência; valor uma por linha, vai à API como string[]. */
  | (BaseField & { kind: "tags" })
  | (BaseField & {
      kind: "choice";
      options: readonly { value: string; label: string }[];
      /** Sempre uma opção ativa (com esta padrão) ou opcional: tocar de novo na ativa limpa a escolha. */
      defaultValue?: string;
      /** 601a: o valor vai à API como número (ex.: níveis 1 a 5). */
      numeric?: boolean;
      /** 601a: classe extra do segmentado (ex.: "lvl", botões de 44 px). */
      className?: string;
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
  /** Data do dia na linha e do agrupamento por mês (null: sem data). */
  dateOf: (item: RecordItem) => string | null;
  /** Grupos próprios no lugar dos meses, na ordem da lista (ex.: "Em andamento", "Concluídos"). */
  groupOf?: (item: RecordItem) => string;
  /** Texto do dia quando dateOf dá null (ex.: "—"); sem ele, a linha fica sem dia. */
  noDate?: string;
  /** 706: o próprio renderRow põe o dia (recebido em `day`) onde a ordem do tipo pede (padrão: dia no começo). */
  dateInRow?: boolean;
  /** Conteúdo da linha da lista (ao lado do dia, ou com ele dentro, se dateInRow). */
  renderRow: (item: RecordItem, day?: ReactNode) => ReactNode;
  /** "Nenhum Feedback ainda. Use Novo registro para guardar o primeiro." */
  empty: string;
  /** "da mais recente para a mais antiga" */
  order: string;
  /** 601a: grupo do menu (padrão: Registros). */
  menuGroup?: "registros" | "crescimento";
  /** 601a: lista corrida, sem títulos de mês ou de grupo (ex.: Competências, em ordem alfabética). */
  flat?: boolean;
  /** 602: texto do botão de salvar, igual ao criar e ao editar (padrão: "Salvar X" e "Salvar alterações"). */
  saveLabel?: string;
  /** 602: aviso sem impedir quando o campo repete o de outro item (sem diferenciar maiúsculas). */
  duplicate?: { field: string; message: string };
  /** 603b: anexo do item (grupo na gaveta e rótulo na lista). extra: fica em "Quer contar mais?". */
  attachment?: { legend: string; label: string; extra: boolean };
};

/** Valores do formulário em branco (ou do item, ao editar). */
export function initialValues(fields: readonly FieldSpec[], item: RecordItem | null, today: string): FieldValues {
  const values: FieldValues = {};
  for (const field of fields) {
    const current = item?.[field.name];
    if (field.kind === "deliveries") values[field.name] = linkedIds(item?.[field.from]);
    else if (field.kind === "tags") values[field.name] = tagValueOf(item?.[field.name]);
    else if (item) values[field.name] = current === null || current === undefined ? null : String(current);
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
    if (field.when && !field.when(values)) {
      body[field.name] = null;
      continue;
    }
    if (field.kind === "deliveries") body[field.name] = idsOf(value);
    else if (field.kind === "tags") body[field.name] = tagsOf(value);
    else if (field.kind === "choice" && field.numeric) body[field.name] = value === null ? null : Number(value);
    else if (field.kind === "number") body[field.name] = value === null || value.trim() === "" ? null : Number(value);
    else if (field.kind === "date") body[field.name] = value ?? "";
    else body[field.name] = value;
  }
  return body;
}

/** Ids das Entregas já ligadas ao item ([{ id }]) no formato do valor do campo. */
const linkedIds = (linked: unknown): string =>
  Array.isArray(linked) ? linked.map((d) => String((d as { id: unknown }).id)).join(",") : "";

/** "3,7" → [3, 7]. */
export const idsOf = (value: FieldValue): number[] => (value ? value.split(",").map(Number) : []);

/** Datas das listas: moram em format.ts (ticket 202, R7). */
export { dayMonth, monthOf } from "./format.ts";
