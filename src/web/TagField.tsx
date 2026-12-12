// Ticket 601b · Campo "Competências" (etiquetas) de Entrega, Curso e Feedback (docs/design/M6.md §3).
// O valor é uma linha por etiqueta confirmada; a última linha é o texto ainda digitado, que também vai ao salvar
// (sair do campo, clicar em Salvar ou Ctrl+Enter). A regra (120 letras, 20 etiquetas) mora no core.
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { recordsApi } from "./api.ts";

const keyOf = (name: string) => name.trim().normalize("NFC").toLocaleLowerCase("pt-BR");

/** Partes do valor: etiquetas confirmadas e o texto pendente (a última linha). */
function split(value: string | null): { tags: string[]; pending: string } {
  const parts = (value ?? "").split("\n");
  const pending = parts.pop() ?? "";
  return { tags: parts.filter((t) => t.trim() !== ""), pending };
}
const join = (tags: string[], pending: string) => (tags.length || pending ? [...tags, pending].join("\n") : null);

/** Etiquetas que vão à API: as confirmadas mais o texto pendente (o core apara e tira repetidas). */
export const tagsOf = (value: string | null): string[] =>
  (value ?? "")
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean);

/** Lista de nomes do item ao editar, no formato do valor do campo. */
export const tagValueOf = (names: unknown): string | null =>
  Array.isArray(names) && names.length ? `${names.map(String).join("\n")}\n` : null;

/** Uma lista de etiquetas na linha da lista (nada quando não há). */
export function TagChips({ names }: { names: unknown }) {
  if (!Array.isArray(names) || names.length === 0) return null;
  return (
    <ul className="chips" aria-label="Competências">
      {names.map((n) => (
        <li key={String(n)}>{String(n)}</li>
      ))}
    </ul>
  );
}

export function TagField({
  id,
  value,
  error,
  onChange,
}: {
  id: string;
  value: string | null;
  error?: string;
  onChange: (value: string | null) => void;
}) {
  const [known, setKnown] = useState<string[]>([]);
  const [news, setNews] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { tags, pending } = split(value);
  const listId = `${id}-list`;
  const errId = `${id}-err`;
  const helpId = `${id}-help`;

  useEffect(() => {
    let live = true;
    // Sem sugestões (falha ao buscar), o campo continua aceitando texto.
    recordsApi("competencies")
      .list()
      .then((list) => live && setKnown(list.map((c) => String(c.name ?? "")).filter(Boolean)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  /** Confirma os textos (vários, se veio vírgula), usando o nome da Competência que já existe. */
  function commit(texts: string[], rest = "") {
    const next = [...tags];
    let fresh = "";
    for (const raw of texts) {
      const text = raw.trim();
      if (!text) continue;
      const k = keyOf(text);
      if (next.some((t) => keyOf(t) === k)) continue;
      const existing = known.find((n) => keyOf(n) === k);
      next.push(existing ?? text);
      if (!existing) fresh = text;
    }
    if (fresh) setNews(`“${fresh}” é nova: vira Competência técnica sem nível.`);
    onChange(join(next, rest));
  }

  function type(text: string) {
    if (text.includes(",") || text.includes("\n")) {
      const parts = text.split(/[,\n]/);
      const rest = parts.pop() ?? "";
      commit(parts, rest);
    } else onChange(join(tags, text));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && !event.ctrlKey) {
      // Enter confirma a etiqueta e não salva a gaveta.
      event.preventDefault();
      commit([pending]);
    } else if (event.key === "Backspace" && pending === "" && tags.length) {
      event.preventDefault();
      onChange(join(tags.slice(0, -1), ""));
    }
  }

  function remove(name: string) {
    onChange(
      join(
        tags.filter((t) => t !== name),
        pending,
      ),
    );
    inputRef.current?.focus();
  }

  return (
    <div className="field tags-field">
      <p className="q">
        <label htmlFor={id}>Competências</label>
      </p>
      {tags.length ? (
        <ul className="chips tag-chips">
          {tags.map((t) => (
            <li key={keyOf(t)}>
              <span>{t}</span>
              <button type="button" className="chip-x" aria-label={`Remover ${t}`} onClick={() => remove(t)}>
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        ref={inputRef}
        id={id}
        list={listId}
        autoComplete="off"
        placeholder="Ex.: Python, Comunicação"
        value={pending}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${helpId} ${errId}` : helpId}
        onChange={(e) => type(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => pending.trim() && commit([pending])}
      />
      <datalist id={listId}>
        {known.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <p className="meta" id={helpId}>
        Inclui ferramentas e linguagens. Uma nova vira Competência técnica sem nível.
      </p>
      <p className="meta" role="status">
        {news}
      </p>
      {error ? (
        <p className="field-err" id={errId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
