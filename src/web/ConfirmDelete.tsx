import { useEffect, useId, useRef } from "react";

type Props = {
  /** O que vai ser apagado ("a Entrega") e o título. null: a confirmação fica fechada. */
  target: { what: string; title: string } | null;
  /** Frase a mais depois do aviso da Lixeira (ex.: Entrega ligada a Resultados, ticket 203). */
  note?: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * Confirmação de apagar (docs/design/SYSTEM.md): foco em Cancelar; Esc, Cancelar ou clique fora fecham sem mudar nada.
 * Serve à Entrega e à Ação do PDI; os ids vêm de useId porque as duas confirmações ficam na página ao mesmo tempo.
 */
export function ConfirmDelete({ target, note, busy, onCancel, onConfirm }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const open = target !== null;
  const id = useId();

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
      // 302: o foco fica preso na confirmação. Sem isto, o Tab depois de "Apagar" saía para o body.
      if (event.key === "Tab") {
        const buttons = [...(boxRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? [])];
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (!first || !last) return;
        const inside = boxRef.current?.contains(document.activeElement);
        if (event.shiftKey && (!inside || document.activeElement === first)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  return (
    <div className={open ? "cf open" : "cf"} inert={!open}>
      <div className="cf-scrim" onClick={onCancel} aria-hidden="true" />
      <div
        ref={boxRef}
        className="box"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}t`}
        aria-describedby={`${id}d`}
      >
        <h2 id={`${id}t`}>Apagar {target?.what}?</h2>
        <p id={`${id}d`}>
          “{target?.title}” vai para a Lixeira por 30 dias. Lá você pode restaurar.
          {note ? ` ${note}` : null}
        </p>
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
