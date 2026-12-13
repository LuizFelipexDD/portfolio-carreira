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

// Ticket 101 · Lixeira
const numericDate = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
const DAY_MS = 24 * 60 * 60 * 1000;
/** Mesmo prazo do core (TRASH_RETENTION_DAYS). */
const TRASH_DAYS = 30;

/** "09/12/2026" a partir de um instante ISO, no fuso do navegador. */
export const shortNumericDate = (isoInstant: string) => numericDate.format(new Date(isoInstant));

/** Dias inteiros que faltam até o item sair de vez (arredonda para cima; 0 ou menos: já pode sair). */
export const daysLeftInTrash = (deletedAt: string, now = Date.now()) =>
  Math.ceil((Date.parse(deletedAt) + TRASH_DAYS * DAY_MS - now) / DAY_MS);

// Ticket 202 (R7): datas de AAAA-MM-DD das listas e do PDI, todas daqui (sem passar por Date: o dia não muda com o fuso).
/** "20/11/2026" a partir de AAAA-MM-DD (prazo das Ações). */
export const isoNumericDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** "20/11" a partir de AAAA-MM-DD (dia nas listas de Feedback, Curso e Resultado). */
export const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

/** "novembro de 2026" a partir de AAAA-MM-DD (sem mudar o mês por causa do fuso). */
export const monthOf = (iso: string) => monthName.format(new Date(`${iso.slice(0, 7)}-01T00:00:00Z`));

/** 603b: tamanho de arquivo em pt-BR ("2,1 KB", "3,4 MB"). */
const oneDecimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${oneDecimal.format(bytes / 1024)} KB`;
  return `${oneDecimal.format(bytes / (1024 * 1024))} MB`;
}

/** 704: a linha da conversa do Feedback: "1:1 com Ana", só o contexto, "de Ana" ou nada. */
export function conversationLine(context: string | undefined, giver: string | null | undefined): string | null {
  if (context && giver) return `${context} com ${giver}`;
  if (context) return context;
  return giver ? `de ${giver}` : null;
}
