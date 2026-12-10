// Ticket 401 · Menu de 3 pontinhos: "Editar" e "Excluir". PDI (Objetivo e Ação) e, desde o 502, as listas de registros.
// Abre com clique, Enter ou Espaço; fecha com Esc (foco volta aos pontinhos), clique fora, foco fora ou ao escolher.
// Fechar quando o foco ou o clique sai garante um só menu aberto por vez.
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

type Props = {
  /** Nome acessível do botão: "Opções do Objetivo X", "Opções da Entrega X"… */
  label: string;
  /** Atributos de foco e de teste (ex.: data-eg, data-dg): o foco volta aos pontinhos ao fechar a edição ou a confirmação. */
  data: Record<`data-${string}`, string | number>;
  onEdit: () => void;
  onDelete: () => void;
};

export function CardMenu({ label, data, onEdit, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    const outside = (event: Event) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    addEventListener("pointerdown", outside);
    addEventListener("focusin", outside);
    return () => {
      removeEventListener("pointerdown", outside);
      removeEventListener("focusin", outside);
    };
  }, [open]);

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const items = [...(list.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];
      const at = items.indexOf(document.activeElement as HTMLButtonElement);
      const step = event.key === "ArrowDown" ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    }
  };

  const choose = (action: () => void) => {
    setOpen(false);
    // 502: o foco volta aos pontinhos antes da ação, para quem abre a gaveta ou a confirmação saber a origem.
    trigger.current?.focus();
    action();
  };

  return (
    <div ref={wrap} className="pdi-menu">
      <button
        ref={trigger}
        type="button"
        className="pdi-icon-btn"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        {...data}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div ref={list} className="pdi-menu-list" role="menu" id={id} aria-label={label} onKeyDown={onKey}>
          <button type="button" role="menuitem" onClick={() => choose(onEdit)}>
            Editar
          </button>
          <button type="button" role="menuitem" className="del" onClick={() => choose(onDelete)}>
            Excluir
          </button>
        </div>
      )}
    </div>
  );
}
