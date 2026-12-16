import type { Delivery } from "./api.ts";
import { CardMenu } from "./CardMenu.tsx";
import { deliveryDate } from "./format.ts";
import { TagChips } from "./TagField.tsx";

type Props = {
  deliveries: Delivery[] | null;
  error: string | null;
  /** Ticket 101: "Editar" e "Excluir" em cada Entrega (no menu de 3 pontinhos desde o 502). */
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
        <p className="empty empty-box">Nenhuma Entrega ainda. Use Novo registro para guardar a primeira.</p>
      ) : (
        <ul className="entries" aria-label="Entregas">
          {deliveries.map((d) => (
            <li key={d.id} className="entry">
              <div className="entry-body">
                <time className="meta" dateTime={d.date}>
                  {deliveryDate(d.date)}
                </time>
                <span className="entry-title">{d.title}</span>
                {/* 702: o Resultado e o número ou métrica, só quando preenchidos. */}
                {d.result ? <p className="entry-result">{d.result}</p> : null}
                {d.resultMetric ? <p className="entry-result tag">{d.resultMetric}</p> : null}
                <TagChips names={d.competencies} />
              </div>
              <CardMenu
                label={`Opções da Entrega ${d.title}`}
                data={{ "data-edit": d.id, "data-del": d.id }}
                onEdit={() => onEdit(d)}
                onDelete={() => onDelete(d)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
