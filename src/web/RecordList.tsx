import type { RecordItem } from "./api.ts";
import { CardMenu } from "./CardMenu.tsx";
import { dayMonth, monthOf, type RecordKindUi } from "./records.ts";

type Props = {
  ui: RecordKindUi;
  items: RecordItem[] | null;
  /** Falha ao buscar: sem lista ainda, ocupa o lugar dela; com lista, vira um aviso acima e a lista fica. */
  error: string | null;
  onRetry: () => void;
  onEdit: (item: RecordItem) => void;
  onDelete: (item: RecordItem) => void;
};

/** Lista genérica de um tipo simples (R3), agrupada por mês (ou pelos grupos do tipo), na ordem que o core manda. */
export function RecordList({ ui, items, error, onRetry, onEdit, onDelete }: Props) {
  const headingId = `h-${ui.hash}`;
  const groups: { month: string; items: RecordItem[] }[] = [];
  for (const item of items ?? []) {
    const date = ui.dateOf(item);
    const month = ui.flat ? "" : ui.groupOf ? ui.groupOf(item) : date ? monthOf(date) : "Sem data";
    const last = groups[groups.length - 1];
    if (last?.month === month) last.items.push(item);
    else groups.push({ month, items: [item] });
  }
  return (
    <section className="view on" aria-labelledby={headingId}>
      <h1 id={headingId} className="title page-title" tabIndex={-1}>
        {ui.pluralLabel}
      </h1>
      {items ? (
        <p className="meta">
          {items.length} {items.length === 1 ? ui.singular : ui.pluralLabel} · {ui.order}
        </p>
      ) : null}
      {error && items ? (
        <div className="banner" role="alert">
          <span>Não foi possível atualizar a lista. O que está na tela continua valendo.</span>
          <button type="button" className="lnk" onClick={onRetry}>
            Tentar de novo
          </button>
        </div>
      ) : null}
      {error && !items ? (
        <div className="err-box" role="alert">
          {error}{" "}
          <button type="button" className="lnk" onClick={onRetry}>
            Tentar de novo
          </button>
        </div>
      ) : items === null ? (
        <p className="meta">Carregando…</p>
      ) : items.length === 0 ? (
        <p className="empty empty-box">{ui.empty}</p>
      ) : (
        groups.map((group) => (
          <div key={group.month} className="month">
            {ui.flat ? null : <h2 className={ui.groupOf ? "month-h own" : "month-h"}>{group.month}</h2>}
            <ul className="entries" aria-label={ui.flat ? ui.pluralLabel : group.month}>
              {group.items.map((item) => {
                const title = ui.titleOf(item);
                const date = ui.dateOf(item);
                return (
                  <li key={item.id} className="entry">
                    <div className="entry-body">
                      {ui.dateInRow ? (
                        ui.renderRow(item, dayOf(date, ui.noDate))
                      ) : (
                        <>
                          {dayOf(date, ui.noDate)}
                          {ui.renderRow(item)}
                        </>
                      )}
                    </div>
                    <CardMenu
                      label={`Opções ${ui.article === "a" ? "da" : "do"} ${ui.singular} ${title}`}
                      data={{ "data-redit": item.id, "data-rdel": item.id }}
                      onEdit={() => onEdit(item)}
                      onDelete={() => onDelete(item)}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

/** Dia da linha (ou o texto de sem data). */
function dayOf(date: string | null, noDate: string | undefined) {
  if (date)
    return (
      <time className="meta" dateTime={date}>
        {dayMonth(date)}
      </time>
    );
  return noDate ? <span className="meta">{noDate}</span> : null;
}
