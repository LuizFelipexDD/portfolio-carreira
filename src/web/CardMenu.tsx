// Ticket 401 · Menu de 3 pontinhos: "Editar" e "Excluir". PDI (Objetivo e Ação) e, desde o 502, as listas de registros.
// Abre com clique, Enter ou Espaço; fecha com Esc (foco volta aos pontinhos), clique fora, foco fora ou ao escolher.
// Fechar quando o foco ou o clique sai garante um só menu aberto por vez.
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

/** 503: item de menu genérico. Com `checked` definido vira menuitemradio (ex.: menu de Tema). */
export type MenuItem = { label: string; checked?: boolean; className?: string; onSelect: () => void };

type Props = {
  /** 503: conteúdo do botão (padrão: os 3 pontinhos) e classe extra do invólucro. */
  icon?: ReactNode;
  className?: string;
  /** 503: itens próprios; sem eles, o menu é Editar e Excluir. */
  items?: MenuItem[];
  /** Nome acessível do botão: "Opções do Objetivo X", "Opções da Entrega X"… */
  label: string;
  /** Atributos de foco e de teste (ex.: data-eg, data-dg): o foco volta aos pontinhos ao fechar a edição ou a confirmação. */
  data?: Record<`data-${string}`, string | number>;
  onEdit?: () => void;
  onDelete?: () => void;
};

export function CardMenu({ label, data, onEdit, onDelete, icon, className, items }: Props) {
  const entries: MenuItem[] = items ?? [
    { label: "Editar", onSelect: () => onEdit?.() },
    { label: "Excluir", className: "del", onSelect: () => onDelete?.() },
  ];
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    // 503: num menu marcável, o foco vai à opção marcada; senão, ao 1º item.
    const first =
      list.current?.querySelector<HTMLButtonElement>("[aria-checked=true]") ??
      list.current?.querySelector<HTMLButtonElement>("button");
    first?.focus();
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
      const items = [...(list.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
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
    <div ref={wrap} className={className ? `pdi-menu ${className}` : "pdi-menu"}>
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
        {icon ?? (
          <svg className="menu-dots" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <circle cx="4" cy="10" r="2" />
            <circle cx="10" cy="10" r="2" />
            <circle cx="16" cy="10" r="2" />
          </svg>
        )}
      </button>
      {open && (
        <div ref={list} className="pdi-menu-list" role="menu" id={id} aria-label={label} onKeyDown={onKey}>
          {entries.map((item) => (
            <button
              key={item.label}
              type="button"
              {...(item.checked === undefined
                ? { role: "menuitem" }
                : { role: "menuitemradio", "aria-checked": item.checked })}
              className={item.className}
              onClick={() => choose(item.onSelect)}
            >
              {item.label}
              {item.checked && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
