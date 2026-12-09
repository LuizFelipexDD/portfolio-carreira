import { useEffect, useRef } from "react";

type Props = {
  /** O que vai ser apagado ("a Entrega") e o título. null: a confirmação fica fechada. */
  target: { what: string; title: string } | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/** Confirmação de apagar (docs/design/SYSTEM.md): foco em Cancelar; Esc, Cancelar ou clique fora fecham sem mudar nada. */
export function ConfirmDelete({ target, busy, onCancel, onConfirm }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const open = target !== null;

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  return (
    <div className={open ? "cf open" : "cf"} inert={!open}>
      <div className="cf-scrim" onClick={onCancel} aria-hidden="true" />
      <div className="box" role="alertdialog" aria-modal="true" aria-labelledby="cf-t" aria-describedby="cf-d">
        <h2 id="cf-t">Apagar {target?.what}?</h2>
        <p id="cf-d">“{target?.title}” vai para a Lixeira por 30 dias. Lá você pode restaurar.</p>
        <div className="fa">
          <button ref={cancelRef} type="button" className="ghost" onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className="danger" disabled={busy} onClick={onConfirm}>
            Apagar
          </button>
        </div>
      </div>
    </div>
  );
}
