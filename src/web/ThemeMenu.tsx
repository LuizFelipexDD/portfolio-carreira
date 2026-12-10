// Ticket 503 · Botão "Tema" (Automático, Claro, Escuro). Reaproveita o CardMenu com itens marcáveis.
// public/theme.js aplica o tema antes da 1ª pintura e segue o computador; aqui só gravamos a escolha e reaplicamos.
import { useState } from "react";
import { CardMenu } from "./CardMenu.js";

type Choice = "auto" | "light" | "dark";
const NAMES: Record<Choice, string> = { auto: "Automático", light: "Claro", dark: "Escuro" };

function readChoice(): Choice {
  try {
    const v = localStorage.getItem("theme");
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return "auto";
  }
}

function applyChoice(choice: Choice) {
  try {
    if (choice === "auto") localStorage.removeItem("theme");
    else localStorage.setItem("theme", choice);
  } catch {
    // Sem armazenamento (modo privado restrito): o tema vale só nesta visita.
  }
  const apply = (window as Window & { __applyTheme?: () => void }).__applyTheme;
  if (apply) apply();
  else
    document.documentElement.dataset.theme =
      choice === "auto" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : choice;
}

function Icon({ choice }: { choice: Choice }) {
  return (
    <svg
      className="theme-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      {choice === "light" && (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      )}
      {choice === "dark" && <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />}
      {choice === "auto" && (
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

export function ThemeMenu() {
  const [choice, setChoice] = useState<Choice>(readChoice);
  const pick = (next: Choice) => {
    applyChoice(next);
    setChoice(next);
  };
  return (
    <CardMenu
      className="theme-menu"
      label={`Tema: ${NAMES[choice]}`}
      icon={<Icon choice={choice} />}
      items={[
        { label: "Automático (igual ao computador)", checked: choice === "auto", onSelect: () => pick("auto") },
        { label: "Claro", checked: choice === "light", onSelect: () => pick("light") },
        { label: "Escuro", checked: choice === "dark", onSelect: () => pick("dark") },
      ]}
    />
  );
}
