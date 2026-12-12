import { type FormEvent, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { ApiError, api, type Delivery } from "./api.ts";
import { todayIso } from "./format.ts";
import { TagField, tagsOf, tagValueOf } from "./TagField.tsx";

/** Ticket 601b · Campos do Brief em "Quer contar mais?" (todos opcionais, até 5000 letras no core). */
const DETAILS = [
  { name: "whatWasDone", label: "O que foi feito" },
  { name: "valueDelivered", label: "Valor entregue" },
  { name: "challenges", label: "Desafios" },
  { name: "howSolved", label: "Como resolvi" },
] as const;
type DetailName = (typeof DETAILS)[number]["name"];
type Details = Record<DetailName, string>;
const detailsOf = (d: Delivery | null): Details => ({
  whatWasDone: d?.whatWasDone ?? "",
  valueDelivered: d?.valueDelivered ?? "",
  challenges: d?.challenges ?? "",
  howSolved: d?.howSolved ?? "",
});

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved: (delivery: Delivery, seconds: number, edited: boolean) => void;
  /** Ticket 101: com uma Entrega, a gaveta vira "Editar Entrega", já preenchida. */
  editing?: Delivery | null;
  /**
   * Ticket 201: seletor "Entrega | Feedback" no topo, só ao criar. Exceção ao "RecordDrawer intacto" do R3,
   * pedida em docs/design/SYSTEM.md:195 (o seletor fica na mesma gaveta); a mudança só acrescenta esta prop.
   */
  switcher?: ReactNode;
};

/** Primeiro campo de "Quer contar mais?" com erro do core (601b). */
const extraError = (fields: Partial<Record<string, string>>) =>
  [...DETAILS.map((f) => f.name), "competencies"].map((n) => [n, fields[n]]).find(([, t]) => !!t);

/** Gaveta "Nova Entrega" ou "Editar Entrega": só os obrigatórios (título e data). */
export function RecordDrawer({ open, onClose, onSaved, editing = null, switcher }: Props) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todayIso);
  const [error, setError] = useState("");
  const [details, setDetails] = useState<Details>(() => detailsOf(editing));
  const [tags, setTags] = useState<string | null>(() => tagValueOf(editing?.competencies));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const extraRef = useRef<HTMLDetailsElement>(null);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const openedAt = useRef(0);

  useEffect(() => {
    if (!open) return;
    openedAt.current = Date.now();
    titleRef.current?.focus();
  }, [open]);

  // Editar: preenche com a Entrega escolhida já no mesmo render em que a gaveta abre (sem esperar um efeito).
  // Ao sair da edição, volta ao formulário em branco.
  const [shown, setShown] = useState(editing);
  if (editing !== shown) {
    setShown(editing);
    setTitle(editing?.title ?? "");
    setDate(editing?.date ?? todayIso());
    setDetails(detailsOf(editing));
    setTags(tagValueOf(editing?.competencies));
    setFieldErrors({});
    setError("");
  }

  const extraFilled = !!tags || Object.values(details).some((v) => v.trim() !== "");

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const body = { title, date, ...details, competencies: tagsOf(tags) };
      const saved = editing ? await api.updateDelivery(editing.id, body) : await api.createDelivery(body);
      setTitle("");
      setDate(todayIso());
      setDetails(detailsOf(null));
      setTags(null);
      setFieldErrors({});
      setError("");
      onSaved(saved, Math.round((Date.now() - openedAt.current) / 1000), editing !== null);
    } catch (err) {
      // A regra mora no core: a tela mostra a mesma mensagem que a API devolve.
      if (err instanceof ApiError && err.fields.title) {
        setError(err.fields.title);
        titleRef.current?.focus();
      } else if (err instanceof ApiError && err.fields.date) {
        setError(err.fields.date);
        dateRef.current?.focus();
      } else if (err instanceof ApiError && extraError(err.fields)) {
        // Erro num campo de "Quer contar mais?": abre a seção e leva o foco ao campo.
        const [name, text] = extraError(err.fields) as [string, string];
        setFieldErrors({ [name]: text });
        setError("Confira o que está marcado acima.");
        extraRef.current?.setAttribute("open", "");
        document.getElementById(`e-${name}`)?.focus();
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

  return (
    <div className={open ? "drawer-root open" : "drawer-root"}>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div className="drawer" inert={!open} role="dialog" aria-modal="true" aria-labelledby="d-title">
        <div className="dh">
          <h2 id="d-title">{editing ? "Editar Entrega" : "Nova Entrega"}</h2>
          <button className="x" type="button" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </div>
        <form className="db" id="f-ent" noValidate onSubmit={save} onKeyDown={onKeyDown}>
          {editing ? null : switcher}
          <label className="q" htmlFor="e-title">
            O que você entregou? <span className="req">obrigatório</span>
          </label>
          <input
            ref={titleRef}
            className="big"
            id="e-title"
            name="titulo"
            required
            placeholder="Ex.: História de exportação de relatório…"
            autoComplete="off"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div className="two">
            <div>
              <label className="q" htmlFor="e-date">
                Quando? <span className="req">obrigatório</span>
              </label>
              <input
                ref={dateRef}
                id="e-date"
                name="data"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="meta hint">
              {editing
                ? "Mude o que precisar e salve."
                : "Já vem com a data de hoje. Com título e data você já pode salvar."}
            </div>
          </div>
          <details ref={extraRef} className="extra" open={extraFilled || undefined}>
            <summary>Quer contar mais?</summary>
            {DETAILS.map((f) => (
              <div className="field" key={f.name}>
                <p className="q">
                  <label htmlFor={`e-${f.name}`}>{f.label}</label>
                </p>
                <textarea
                  id={`e-${f.name}`}
                  rows={3}
                  value={details[f.name]}
                  aria-invalid={fieldErrors[f.name] ? true : undefined}
                  aria-describedby={fieldErrors[f.name] ? `e-${f.name}-err` : undefined}
                  onChange={(e) => setDetails((d) => ({ ...d, [f.name]: e.target.value }))}
                />
                {fieldErrors[f.name] ? (
                  <p className="field-err" id={`e-${f.name}-err`}>
                    {fieldErrors[f.name]}
                  </p>
                ) : null}
              </div>
            ))}
            {/* Montado só com a gaveta aberta: as sugestões vêm frescas a cada vez. */}
            {open ? (
              <TagField id="e-competencies" value={tags} error={fieldErrors.competencies} onChange={setTags} />
            ) : null}
          </details>
          <div className="err" role="alert">
            {error}
          </div>
        </form>
        <div className="df">
          <span className="meta">Ctrl+Enter também salva.</span>
          <button className="save" type="submit" form="f-ent" disabled={saving}>
            {editing ? "Salvar alterações" : "Salvar Entrega"}
          </button>
        </div>
      </div>
    </div>
  );
}
