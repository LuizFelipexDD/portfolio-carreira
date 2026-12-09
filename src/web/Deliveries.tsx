import type { Delivery } from "./api.ts";
import { deliveryDate } from "./format.ts";

type Props = { deliveries: Delivery[] | null; error: string | null };

export function Deliveries({ deliveries, error }: Props) {
  return (
    <section className="view on" aria-labelledby="h-entregas">
      <h1 id="h-entregas" className="title page-title">
        Entregas
      </h1>
      <p className="meta">Da mais recente para a mais antiga.</p>
      {error ? (
        <p className="err-box">{error}</p>
      ) : deliveries === null ? (
        <p className="meta">Carregando as Entregas…</p>
      ) : deliveries.length === 0 ? (
        <p className="empty">Nenhuma Entrega registrada ainda. Use + Registrar.</p>
      ) : (
        <ul className="entries" aria-label="Entregas">
          {deliveries.map((d) => (
            <li key={d.id} className="entry">
              <time className="meta" dateTime={d.date}>
                {deliveryDate(d.date)}
              </time>
              <span className="entry-title">{d.title}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
