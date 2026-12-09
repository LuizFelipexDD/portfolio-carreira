import { useEffect, useRef } from "react";

type Props = {
  /** O que vai ser apagado e o título. null: a confirmação fica fechada. */
  target: { what: string; title: string } | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * Confirmação de apagar uma Ação do PDI (docs/design/SYSTEM.md): foco em Cancelar; Esc, Cancelar ou clique fora
 * fecham sem mudar nada. Mesmas props do ConfirmDelete do ticket 101, para trocar por ele quando a Ação
 * entrar na Lixeira (tarefa depois do 101 na main).
 */
export function PdiConfirmDelete({ target, busy, onCancel, onConfirm }: Props) {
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

  if (!target) return null;

  return (
    <div className="pdi-cf">
      <div className="pdi-cf-scrim" onClick={onCancel} aria-hidden="true" />
      <div
        className="pdi-cf-box"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="pdi-cf-t"
        aria-describedby="pdi-cf-d"
      >
        <h2 id="pdi-cf-t">Apagar {target.what}?</h2>
        <p id="pdi-cf-d">“{target.title}” sai do bloco e da conta da barra.</p>
        <div className="pdi-fa">
          <button ref={cancelRef} type="button" className="pdi-ghost" onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className="pdi-danger" disabled={busy} onClick={onConfirm}>
            Apagar
          </button>
        </div>
      </div>
    </div>
  );
}
