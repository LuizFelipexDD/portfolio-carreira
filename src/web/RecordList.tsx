import type { RecordItem } from "./api.ts";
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
    const month = ui.groupOf ? ui.groupOf(item) : date ? monthOf(date) : "Sem data";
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
        <p className="empty">{ui.empty}</p>
      ) : (
        groups.map((group) => (
          <div key={group.month} className="month">
            <h2 className={ui.groupOf ? "month-h own" : "month-h"}>{group.month}</h2>
            <ul className="entries" aria-label={group.month}>
              {group.items.map((item) => {
                const title = ui.titleOf(item);
                const date = ui.dateOf(item);
                return (
                  <li key={item.id} className="entry">
                    <div className="entry-body">
                      {date ? (
                        <time className="meta" dateTime={date}>
                          {dayMonth(date)}
                        </time>
                      ) : ui.noDate ? (
                        <span className="meta">{ui.noDate}</span>
                      ) : null}
                      {ui.renderRow(item)}
                    </div>
                    <div className="acts">
                      <button
                        type="button"
                        className="lnk"
                        data-redit={item.id}
                        aria-label={`Editar ${ui.singular} ${title}`}
                        onClick={() => onEdit(item)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="lnk del"
                        data-rdel={item.id}
                        aria-label={`Apagar ${ui.singular} ${title}`}
                        onClick={() => onDelete(item)}
                      >
                        Apagar
                      </button>
                    </div>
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
