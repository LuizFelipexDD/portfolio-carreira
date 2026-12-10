import { type FormEvent, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { ApiError, api, type Delivery } from "./api.ts";
import { todayIso } from "./format.ts";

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

/** Gaveta "Nova Entrega" ou "Editar Entrega": só os obrigatórios (título e data). */
export function RecordDrawer({ open, onClose, onSaved, editing = null, switcher }: Props) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todayIso);
  const [error, setError] = useState("");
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
    setError("");
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const saved = editing
        ? await api.updateDelivery(editing.id, { title, date })
        : await api.createDelivery({ title, date });
      setTitle("");
      setDate(todayIso());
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
