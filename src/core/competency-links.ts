// Etiquetas de Competência nas gavetas (ticket 601b, ADR 0008): Entrega, Curso e Feedback ligam por nome;
// nome igual (sem caixa, acento conta) liga à Competência ativa, nome novo cria uma técnica sem nível.
// A ligação só muda dentro da transação de quem grava o item: item inválido não deixa Competência nova para trás.
import type Database from "better-sqlite3";
import { competencyNameKey } from "./competency.ts";
import { ValidationError } from "./errors.ts";
import { visibleLength } from "./schemas.ts";

export const TAG_NAME_MAX = 120;
export const TAGS_MAX = 20;

export const TAG_MESSAGES = {
  invalid: "Escreva as Competências como uma lista de nomes.",
  tooLong: `Use no máximo ${TAG_NAME_MAX} caracteres em cada Competência.`,
  tooMany: `Use no máximo ${TAGS_MAX} Competências por registro.`,
  competencyChoose: "Escolha uma Competência da lista.",
} as const;

const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });
export const byName = (a: string, b: string) => collator.compare(a, b);

/**
 * Lê "competencies" da entrada. undefined: o campo não veio (editar mantém). Vazias são ignoradas e
 * repetidas (mesma chave) contam uma vez. Lança ValidationError em fields.competencies.
 */
export function parseTags(input: unknown): string[] | undefined {
  if (typeof input !== "object" || input === null || !("competencies" in input)) return undefined;
  const value = (input as { competencies: unknown }).competencies;
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) {
    throw new ValidationError({ competencies: TAG_MESSAGES.invalid });
  }
  const seen = new Map<string, string>();
  for (const raw of value as string[]) {
    const name = raw.trim().normalize("NFC");
    if (name === "") continue;
    if (visibleLength(name) > TAG_NAME_MAX) throw new ValidationError({ competencies: TAG_MESSAGES.tooLong });
    const key = competencyNameKey(name);
    if (!seen.has(key)) seen.set(key, name);
  }
  if (seen.size > TAGS_MAX) throw new ValidationError({ competencies: TAG_MESSAGES.tooMany });
  return [...seen.values()];
}

/** Junta os erros de campo de vários passos de validação num só ValidationError. */
export function validateAll<T extends unknown[]>(...steps: { [K in keyof T]: () => T[K] }): T {
  const fields: Record<string, string> = {};
  const results = steps.map((step) => {
    try {
      return step();
    } catch (error) {
      if (error instanceof ValidationError) {
        Object.assign(fields, error.fields);
        return undefined;
      }
      throw error;
    }
  });
  if (Object.keys(fields).length > 0) throw new ValidationError(fields);
  return results as T;
}

/** Acha a Competência ativa pelo nome ou cria uma técnica sem nível (critério 3). Use dentro de uma transação. */
export function createCompetencyResolver(db: Database.Database) {
  const findActive = db.prepare<[string], { id: number }>(
    "SELECT id FROM competency WHERE name_key = ? AND deleted_at IS NULL",
  );
  const insert = db.prepare<[string, string, string, string], { id: number }>(
    `INSERT INTO competency (name, name_key, type, current_level, target_level, created_at, updated_at)
     VALUES (?, ?, 'technical', NULL, NULL, ?, ?) RETURNING id`,
  );
  return (name: string): number => {
    const key = competencyNameKey(name);
    const found = findActive.get(key);
    if (found) return found.id;
    const now = new Date().toISOString();
    const row = insert.get(name, key, now, now);
    if (!row) throw new Error("A Competência não foi gravada.");
    return row.id;
  };
}

/** Ligações de um tipo (tabela e coluna vêm só de constantes do código). */
export function createTagLinks(db: Database.Database, table: string, itemColumn: string) {
  const resolveId = createCompetencyResolver(db);
  // Só tira ligações com Competências ativas: a tela não vê as da Lixeira, e restaurar precisa delas (ADR 0008).
  const clear = db.prepare<[number]>(
    `DELETE FROM ${table} WHERE ${itemColumn} = ?
     AND competency_id IN (SELECT id FROM competency WHERE deleted_at IS NULL)`,
  );
  const link = db.prepare<[number, number]>(
    `INSERT OR IGNORE INTO ${table} (${itemColumn}, competency_id) VALUES (?, ?)`,
  );
  // Só Competências fora da Lixeira aparecem; a ligação fica guardada para o restaurar.
  const namesOne = db.prepare<[number], { name: string }>(
    `SELECT c.name FROM ${table} l JOIN competency c ON c.id = l.competency_id
     WHERE l.${itemColumn} = ? AND c.deleted_at IS NULL`,
  );
  const namesAll = db.prepare<[], { item: number; name: string }>(
    `SELECT l.${itemColumn} AS item, c.name FROM ${table} l JOIN competency c ON c.id = l.competency_id
     WHERE c.deleted_at IS NULL`,
  );
  return {
    /** Troca as ligações do item pelos nomes dados. */
    set(itemId: number, names: string[]): void {
      clear.run(itemId);
      for (const name of names) link.run(itemId, resolveId(name));
    },
    namesOf(itemId: number): string[] {
      return namesOne
        .all(itemId)
        .map((r) => r.name)
        .sort(byName);
    },
    /** Todos os nomes por item, para montar uma lista sem uma consulta por linha. */
    allNames(): Map<number, string[]> {
      const map = new Map<number, string[]>();
      for (const { item, name } of namesAll.all()) map.set(item, [...(map.get(item) ?? []), name]);
      for (const names of map.values()) names.sort(byName);
      return map;
    },
  };
}

type Base<T extends { id: number }> = {
  create(input: unknown): T;
  update(id: number, input: unknown): T | null;
  get(id: number): T | null;
  list(...args: never[]): T[];
};

/** Acrescenta "competencies" a um tipo de registro: create, update e list devolvem os nomes ligados. */
export function withCompetencies<T extends { id: number }, B extends Base<T>>(
  db: Database.Database,
  base: B,
  table: string,
  itemColumn: string,
  validate: (input: unknown, id?: number) => unknown,
) {
  const links = createTagLinks(db, table, itemColumn);
  type Tagged = T & { competencies: string[] };
  const tagged = (item: T, names?: Map<number, string[]>): Tagged => ({
    ...item,
    competencies: names ? (names.get(item.id) ?? []) : links.namesOf(item.id),
  });

  const create = db.transaction((input: unknown, tags: string[]): T => {
    const item = base.create(input);
    links.set(item.id, tags);
    return item;
  });
  const update = db.transaction((id: number, input: unknown, tags: string[] | undefined): T | null => {
    const item = base.update(id, input);
    if (item && tags !== undefined) links.set(item.id, tags);
    return item;
  });

  return {
    ...base,
    create(input: unknown): Tagged {
      const [, tags] = validateAll<[unknown, string[] | undefined]>(
        () => validate(input),
        () => parseTags(input),
      );
      return tagged(create(input, tags ?? []));
    },
    get(id: number): Tagged | null {
      const item = base.get(id);
      return item ? tagged(item) : null;
    },
    update(id: number, input: unknown): Tagged | null {
      const [, tags] = validateAll<[unknown, string[] | undefined]>(
        () => validate(input, id),
        () => parseTags(input),
      );
      const item = update(id, input, tags);
      return item ? tagged(item) : null;
    },
    list(...args: Parameters<B["list"]>): Tagged[] {
      const names = links.allNames();
      return (base.list as (...a: unknown[]) => T[])(...args).map((item) => tagged(item, names));
    },
  };
}
