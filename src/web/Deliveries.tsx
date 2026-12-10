import type { Delivery } from "./api.ts";
import { deliveryDate } from "./format.ts";

type Props = {
  deliveries: Delivery[] | null;
  error: string | null;
  /** Ticket 101: "Editar" e "Apagar" em cada Entrega. */
  onEdit: (delivery: Delivery) => void;
  onDelete: (delivery: Delivery) => void;
};

export function Deliveries({ deliveries, error, onEdit, onDelete }: Props) {
  return (
    <section className="view on" aria-labelledby="h-entregas">
      <h1 id="h-entregas" className="title page-title" tabIndex={-1}>
        Entregas
      </h1>
      <p className="meta">Da mais recente para a mais antiga.</p>
      {error ? (
        <p className="err-box">{error}</p>
      ) : deliveries === null ? (
        <p className="meta">Carregando as Entregas…</p>
      ) : deliveries.length === 0 ? (
        <p className="empty">Nenhuma Entrega ainda. Use Novo registro para guardar a primeira.</p>
      ) : (
        <ul className="entries" aria-label="Entregas">
          {deliveries.map((d) => (
            <li key={d.id} className="entry">
              <div className="entry-body">
                <time className="meta" dateTime={d.date}>
                  {deliveryDate(d.date)}
                </time>
                <span className="entry-title">{d.title}</span>
              </div>
              <div className="acts">
                <button
                  type="button"
                  className="lnk"
                  data-edit={d.id}
                  aria-label={`Editar Entrega ${d.title}`}
                  onClick={() => onEdit(d)}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className="lnk del"
                  data-del={d.id}
                  aria-label={`Apagar Entrega ${d.title}`}
                  onClick={() => onDelete(d)}
                >
                  Apagar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
