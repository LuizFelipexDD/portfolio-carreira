import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { ApiError, api, type Delivery } from "./api.ts";
import { todayIso } from "./format.ts";

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved: (delivery: Delivery, seconds: number) => void;
};

/** Gaveta "Nova Entrega": só os obrigatórios no M0 (título e data). */
export function RecordDrawer({ open, onClose, onSaved }: Props) {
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

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const saved = await api.createDelivery({ title, date });
      setTitle("");
      setDate(todayIso());
      setError("");
      onSaved(saved, Math.round((Date.now() - openedAt.current) / 1000));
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
          <h2 id="d-title">Nova Entrega</h2>
          <button className="x" type="button" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </div>
        <form className="db" id="f-ent" noValidate onSubmit={save} onKeyDown={onKeyDown}>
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
            <div className="meta hint">Já vem com a data de hoje. Com título e data você já pode salvar.</div>
          </div>
          <div className="err" role="alert">
            {error}
          </div>
        </form>
        <div className="df">
          <span className="meta">Ctrl+Enter também salva.</span>
          <button className="save" type="submit" form="f-ent" disabled={saving}>
            Salvar Entrega
          </button>
        </div>
      </div>
    </div>
  );
}
