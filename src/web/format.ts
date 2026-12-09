// Datas sempre com Intl em pt-BR (docs/design/SYSTEM.md, seção 8).

/** Hoje em AAAA-MM-DD no fuso do navegador. */
export const todayIso = () => new Intl.DateTimeFormat("en-CA").format(new Date());

const longDate = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortDate = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "Quarta-feira, 9 de dezembro de 2026" */
export function greetingDate(date = new Date()): string {
  const text = longDate.format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "20 de nov. de 2026" a partir de AAAA-MM-DD (sem mudar o dia por causa do fuso). */
export const deliveryDate = (iso: string) => shortDate.format(new Date(`${iso}T00:00:00Z`));
