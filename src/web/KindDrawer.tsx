import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { ApiError, type RecordItem, recordsApi } from "./api.ts";
import { todayIso } from "./format.ts";
import { type FieldSpec, type FieldValues, initialValues, payloadOf, type RecordKindUi } from "./records.ts";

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
  const formRef = useRef<HTMLFormElement>(null);
  const openedAt = useRef(Date.now());
  const formId = `f-${ui.kind}`;
  // Campo com condição (ex.: "Quando concluiu?") só existe na gaveta enquanto ela vale.
  const shown = ui.fields.filter((f) => !f.when || f.when(values));
  const hasExtra = shown.some((f) => f.extra);
  const extraFilled = ui.fields.some((f) => f.extra && values[f.name]);

  useEffect(() => {
    // O foco vai ao primeiro campo do tipo, não ao seletor "Entrega | ..." (ticket 202).
    firstField(formRef.current)?.focus();
  }, []);

  const set = (name: string, value: string | null) => setValues((v) => ({ ...v, [name]: value }));

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const api = recordsApi(ui.plural);
      const body = payloadOf(ui.fields, values);
      const saved = editing ? await api.update(editing.id, body) : await api.create(body);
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
      onChange={(v) => set(field.name, v)}
    />
  );

  return (
    <div className="drawer-root open">
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div className="drawer" role="dialog" aria-modal="true" aria-labelledby={`${formId}-title`}>
        <div className="dh">
          <h2 id={`${formId}-title`}>
            {editing ? "Editar" : "Registrar"} {ui.singular}
          </h2>
          <button className="x" type="button" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </div>
        <form ref={formRef} className="db" id={formId} noValidate onSubmit={save} onKeyDown={onKeyDown}>
          {editing ? null : switcher}
          {shown.filter((f) => !f.extra).map(render)}
          {hasExtra ? (
            <details className="extra" open={extraFilled || undefined}>
              <summary>Quer contar mais?</summary>
              {shown.filter((f) => f.extra).map(render)}
            </details>
          ) : null}
          <div className="err" role="alert">
            {error}
          </div>
        </form>
        <div className="df">
          <span className="meta">Ctrl+Enter também salva.</span>
          <button className="save" type="submit" form={formId} disabled={saving}>
            {editing ? "Salvar alterações" : `Salvar ${ui.singular}`}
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
  onChange,
}: {
  id: string;
  field: FieldSpec;
  value: string | null;
  error?: string;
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
  if (field.kind === "choice") {
    return (
      <fieldset className="field">
        <legend className="q">
          {field.label}
          {req}
        </legend>
        <div className="pdi-seg" id={id} tabIndex={-1}>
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
      {error ? (
        <p className="field-err" id={errId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
