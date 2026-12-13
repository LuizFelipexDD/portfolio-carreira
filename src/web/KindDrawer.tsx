import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import {
  type AttachmentChange,
  AttachmentError,
  AttachmentField,
  applyAttachment,
  attachmentOf,
  sizeError,
  TYPE_ERROR,
} from "./AttachmentField.tsx";
import { ApiError, api, type Delivery, type RecordItem, recordsApi } from "./api.ts";
import { dayMonth, todayIso } from "./format.ts";
import { type FieldSpec, type FieldValues, idsOf, initialValues, payloadOf, type RecordKindUi } from "./records.ts";
import { TagField } from "./TagField.tsx";

export type RegisterKind = "delivery" | string;

/** Primeiro campo da gaveta, fora do seletor de tipo (que só tem botões). */
const firstField = (form: HTMLFormElement | null) =>
  form?.querySelector<HTMLElement>(".field input, .field textarea, .field button[aria-pressed]") ??
  form?.querySelector<HTMLElement>("input, textarea");

/** Seletor "Entrega | Feedback" no topo da gaveta de registro (só ao criar). */
export function KindSwitch({
  current,
  kinds,
  onPick,
}: {
  current: RegisterKind;
  kinds: readonly { kind: RegisterKind; label: string }[];
  onPick: (kind: RegisterKind) => void;
}) {
  return (
    <fieldset className="kind-switch">
      <legend className="meta">O que você quer registrar?</legend>
      <div className="pdi-seg">
        {kinds.map((k) => (
          <button
            key={k.kind}
            type="button"
            aria-pressed={current === k.kind}
            onClick={(event) => {
              if (current !== k.kind) onPick(k.kind);
              // Já é este tipo: segue para o primeiro campo dele (ticket 202).
              else firstField(event.currentTarget.form)?.focus();
            }}
          >
            {k.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

type Props = {
  ui: RecordKindUi;
  /** null: registrar novo; com item: editar. */
  editing: RecordItem | null;
  switcher?: React.ReactNode;
  onClose: () => void;
  onSaved: (item: RecordItem, seconds: number, edited: boolean) => void;
};

/** Gaveta genérica guiada pela lista de campos (R3). Montada só enquanto aberta. */
export function KindDrawer({ ui, editing, switcher, onClose, onSaved }: Props) {
  const [values, setValues] = useState<FieldValues>(() => initialValues(ui.fields, editing, todayIso()));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // 603b: o item já salvo nesta gaveta (o envio do arquivo pode falhar depois de salvar o item).
  const [current, setCurrent] = useState<RecordItem | null>(editing);
  const [change, setChange] = useState<AttachmentChange>({ kind: "none" });
  const [attError, setAttError] = useState("");
  const attFocus = useRef<HTMLButtonElement>(null);
  const att = ui.attachment;
  const formRef = useRef<HTMLFormElement>(null);
  const openedAt = useRef(Date.now());
  const formId = `f-${ui.kind}`;
  // Campo com condição (ex.: "Quando concluiu?") só existe na gaveta enquanto ela vale.
  const shown = ui.fields.filter((f) => !f.when || f.when(values));
  const hasExtra = shown.some((f) => f.extra);
  const extraFilled = ui.fields.some((f) => f.extra && values[f.name]);
  // 602: aviso de repetido (ex.: ciclo da Avaliação). Só avisa; quem decide é a pessoa.
  const [others, setOthers] = useState<RecordItem[]>([]);
  const dup = ui.duplicate;
  useEffect(() => {
    if (!dup) return;
    let live = true;
    recordsApi(ui.plural)
      .list()
      .then((list) => live && setOthers(list))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [dup, ui.plural]);
  const keyOf = (v: unknown) => (typeof v === "string" ? v.trim().toLocaleLowerCase("pt-BR") : "");
  const typed = dup ? keyOf(values[dup.field]) : "";
  const repeated =
    dup && typed !== "" && others.some((o) => o.id !== editing?.id && keyOf(o[dup.field]) === typed)
      ? dup.message
      : undefined;

  useEffect(() => {
    // O foco vai ao primeiro campo do tipo, não ao seletor "Entrega | ..." (ticket 202).
    firstField(formRef.current)?.focus();
  }, []);

  const set = (name: string, value: string | null) => setValues((v) => ({ ...v, [name]: value }));

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (saving) return;
    // 603b: arquivo recusado ao escolher (ex.: maior que 20 MB): a gaveta não salva até escolher outro.
    if (attError) {
      attFocus.current?.focus();
      return;
    }
    setSaving(true);
    try {
      const api = recordsApi(ui.plural);
      const body = payloadOf(ui.fields, values);
      const saved = current ? await api.update(current.id, body) : await api.create(body);
      setCurrent(saved);
      if (att && change.kind !== "none") {
        try {
          await applyAttachment(ui.plural, saved.id, change);
        } catch (err) {
          const status = err instanceof AttachmentError ? err.status : 0;
          if (status === 400 || status === 413) {
            const file = change.kind === "file" ? change.file : null;
            setAttError(status === 413 && file ? sizeError(file.size) : TYPE_ERROR);
            setError("");
          } else {
            setAttError("");
            setError(
              `${ui.article === "a" ? "A" : "O"} ${ui.singular} foi ${ui.article === "a" ? "salva" : "salvo"}, mas o arquivo não foi enviado. Tente de novo.`,
            );
          }
          if (att.extra) formRef.current?.querySelector("details")?.setAttribute("open", "");
          attFocus.current?.focus();
          return;
        }
      }
      onSaved(saved, Math.round((Date.now() - openedAt.current) / 1000), editing !== null);
    } catch (err) {
      // A regra mora no core: a tela mostra as mensagens que a API devolve, campo a campo.
      const fields = err instanceof ApiError ? err.fields : {};
      const named = Object.fromEntries(Object.entries(fields).filter((e): e is [string, string] => !!e[1]));
      setFieldErrors(named);
      const first = shown.find((f) => named[f.name]);
      if (first) {
        setError("Confira o que está marcado acima.");
        if (first.extra) formRef.current?.querySelector("details")?.setAttribute("open", "");
        document.getElementById(`${formId}-${first.name}`)?.focus();
      } else {
        setError(err instanceof Error ? err.message : "Não foi possível salvar. Tente de novo.");
      }
    } finally {
      setSaving(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Enter" && event.ctrlKey) {
      event.preventDefault();
      event.currentTarget.requestSubmit();
    }
  }

  const render = (field: FieldSpec) => (
    <Field
      key={field.name}
      id={`${formId}-${field.name}`}
      field={field}
      value={values[field.name] ?? null}
      error={fieldErrors[field.name]}
      warning={dup?.field === field.name ? (repeated ?? "") : undefined}
      onChange={(v) => set(field.name, v)}
    />
  );

  const attachmentField = att ? (
    <AttachmentField
      id={`${formId}-attachment`}
      legend={att.legend}
      href={current ? `/api/${ui.plural}/${current.id}/attachment` : ""}
      saved={attachmentOf(current)}
      change={change}
      error={attError}
      focusRef={attFocus}
      onChange={(c) => {
        setChange(c);
        setAttError("");
      }}
      onError={setAttError}
    />
  ) : null;

  /** 601a: o Tab fica preso na gaveta (do último volta ao primeiro, e ao contrário com Shift). */
  function trapTab(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const all = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        "button:not([disabled]), input:not([disabled]), textarea:not([disabled]), summary, [href]",
      ),
    ].filter((el) => el.offsetParent !== null);
    const first = all[0];
    const last = all[all.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="drawer-root open">
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div className="drawer" role="dialog" aria-modal="true" aria-labelledby={`${formId}-heading`} onKeyDown={trapTab}>
        <div className="dh">
          <h2 id={`${formId}-heading`}>
            {editing ? "Editar" : "Registrar"} {ui.singular}
          </h2>
          <button className="x" type="button" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </div>
        <form ref={formRef} className="db" id={formId} noValidate onSubmit={save} onKeyDown={onKeyDown}>
          {editing ? null : switcher}
          {shown.filter((f) => !f.extra).map(render)}
          {att && !att.extra ? attachmentField : null}
          {hasExtra ? (
            <details className="extra" open={extraFilled || (att?.extra && attachmentOf(editing)) ? true : undefined}>
              <summary>Quer contar mais?</summary>
              {shown.filter((f) => f.extra).map(render)}
              {att?.extra ? attachmentField : null}
            </details>
          ) : null}
          <div className="err" role="alert">
            {error}
          </div>
        </form>
        <div className="df">
          <span className="meta">Ctrl+Enter também salva.</span>
          <button className="save" type="submit" form={formId} disabled={saving}>
            {saving ? "Salvando…" : (ui.saveLabel ?? (editing ? "Salvar alterações" : `Salvar ${ui.singular}`))}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({
  id,
  field,
  value,
  error,
  warning,
  onChange,
}: {
  id: string;
  field: FieldSpec;
  value: string | null;
  error?: string;
  warning?: string;
  onChange: (value: string | null) => void;
}) {
  const errId = `${id}-err`;
  // O rótulo é só a pergunta; "obrigatório" fica ao lado (o campo leva aria-required).
  const req = field.required ? <span className="req"> obrigatório</span> : null;
  const common = {
    id,
    "aria-required": field.required ? true : undefined,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? errId : undefined,
  } as const;
  let control: React.ReactNode;
  if (field.kind === "deliveries") {
    return <DeliveryPicker id={id} label={field.label} value={value} error={error} onChange={onChange} />;
  }
  if (field.kind === "tags") return <TagField id={id} value={value} error={error} onChange={onChange} />;
  if (field.kind === "choice") {
    return (
      <fieldset className="field">
        <legend className="q">
          {field.label}
          {req}
        </legend>
        <div className={field.className ? `pdi-seg ${field.className}` : "pdi-seg"} id={id} tabIndex={-1}>
          {field.options.map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={value === o.value}
              // Com padrão, sempre há uma opção; sem padrão, tocar de novo na ativa limpa a escolha.
              onClick={() => onChange(value === o.value && !field.defaultValue ? null : o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>
        {error ? (
          <p className="field-err" id={errId}>
            {error}
          </p>
        ) : null}
      </fieldset>
    );
  }
  if (field.kind === "longtext") {
    control = (
      <textarea
        {...common}
        rows={field.rows ?? 4}
        placeholder={field.placeholder}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  } else {
    control = (
      <input
        {...common}
        className={field.kind === "text" && field.required ? "big" : undefined}
        type={field.kind === "date" ? "date" : field.kind === "number" ? "number" : "text"}
        inputMode={field.kind === "number" ? "decimal" : undefined}
        autoComplete="off"
        placeholder={"placeholder" in field ? field.placeholder : undefined}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  return (
    <div className="field">
      <p className="q">
        <label htmlFor={id}>{field.label}</label>
        {req}
      </p>
      {control}
      {field.help ? <p className="meta">{field.help}</p> : null}
      {warning === undefined ? null : (
        <p className="meta" role="status">
          {warning}
        </p>
      )}
      {error ? (
        <p className="field-err" id={errId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Ticket 203 · "Entregas ligadas": caixas só com Entregas fora da Lixeira, busca por nome e contagem ao vivo.
 * A Entrega na Lixeira nem aparece aqui; a ligação com ela fica no core (R3) e volta ao restaurar.
 */
function DeliveryPicker({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string | null;
  error?: string;
  onChange: (value: string | null) => void;
}) {
  const [deliveries, setDeliveries] = useState<Delivery[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const labelId = `${id}-label`;
  const errId = `${id}-err`;
  const chosen = new Set(idsOf(value));

  useEffect(() => {
    let live = true;
    api
      .deliveries()
      .then((list) => live && setDeliveries(list))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const toggle = (deliveryId: number, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(deliveryId);
    else next.delete(deliveryId);
    onChange(next.size ? [...next].join(",") : null);
  };
  const needle = query.trim().toLocaleLowerCase("pt-BR");
  const visible = (deliveries ?? []).filter((d) => !needle || d.title.toLocaleLowerCase("pt-BR").includes(needle));

  let body: React.ReactNode;
  if (failed) {
    body = (
      <p className="meta" id={id} tabIndex={-1}>
        Não foi possível carregar as Entregas. Feche e abra de novo para tentar.
      </p>
    );
  } else if (deliveries === null) {
    body = (
      <p className="meta" id={id} tabIndex={-1}>
        Carregando Entregas…
      </p>
    );
  } else if (deliveries.length === 0) {
    body = (
      <p className="empty" id={id} tabIndex={-1}>
        Você ainda não tem Entregas. Registre uma Entrega para ligar aqui.
      </p>
    );
  } else {
    body = (
      <>
        <input
          id={id}
          className="pick-search"
          type="search"
          aria-label="Buscar Entrega"
          placeholder="Buscar Entrega"
          autoComplete="off"
          value={query}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errId : undefined}
          onChange={(e) => setQuery(e.target.value)}
        />
        <fieldset className="pick" aria-labelledby={labelId}>
          {visible.map((d) => (
            <label key={d.id}>
              <input type="checkbox" checked={chosen.has(d.id)} onChange={(e) => toggle(d.id, e.target.checked)} />
              <span>{d.title}</span>
              <small>{dayMonth(d.date)}</small>
            </label>
          ))}
        </fieldset>
        {visible.length === 0 ? <p className="meta">Nenhuma Entrega com esse nome.</p> : null}
      </>
    );
  }

  return (
    <div className="field">
      <p className="q" id={labelId}>
        {label}{" "}
        <span className="fill">
          · {chosen.size} {chosen.size === 1 ? "ligada" : "ligadas"}
        </span>
      </p>
      {body}
      {error ? (
        <p className="field-err" id={errId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
