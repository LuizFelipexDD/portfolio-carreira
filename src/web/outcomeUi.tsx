// Ticket 203 · Configuração de tela do Resultado (textos do protótipo M2 e SYSTEM.md seção 9).
// O único campo próprio é "Entregas ligadas" (kind "deliveries"); lista, gaveta e rotas vêm da base do 201.
import type { RecordItem } from "./api.ts";
import type { RecordKindUi } from "./records.ts";

type Linked = { id: number; title: string };
const linkedOf = (item: RecordItem): Linked[] => (Array.isArray(item.deliveries) ? (item.deliveries as Linked[]) : []);

export const OUTCOME_UI: RecordKindUi = {
  kind: "outcome",
  plural: "outcomes",
  hash: "resultados",
  singular: "Resultado",
  pluralLabel: "Resultados",
  article: "o",
  order: "da mais recente para a mais antiga",
  empty: "Nenhum Resultado ainda. Use Novo registro para guardar o primeiro.",
  fields: [
    { name: "date", kind: "date", label: "Quando?", required: true, defaultToday: true },
    { name: "description", kind: "longtext", label: "Qual foi o impacto?", required: true, rows: 3 },
    { name: "metric", kind: "text", label: "Número ou métrica", placeholder: "Ex.: 40% mais rápido" },
    { name: "deliveryIds", kind: "deliveries", label: "Entregas ligadas", from: "deliveries" },
  ],
  titleOf: (item: RecordItem) => String(item.description ?? ""),
  dateOf: (item: RecordItem) => (typeof item.date === "string" ? item.date : null),
  renderRow: (item: RecordItem) => {
    const linked = linkedOf(item);
    return (
      <>
        <span className="entry-title">{String(item.description ?? "")}</span>
        {item.metric ? <span className="metric">{String(item.metric)}</span> : null}
        {linked.length ? (
          <ul className="chips" aria-label="Entregas ligadas">
            {linked.map((d) => (
              <li key={d.id}>{d.title}</li>
            ))}
          </ul>
        ) : (
          <span className="meta">Sem Entrega ligada</span>
        )}
      </>
    );
  },
};
