import type { TrashItem } from "./api.ts";
import { daysLeftInTrash, shortNumericDate } from "./format.ts";
import { RECORD_KINDS } from "./recordKinds.ts";

/** Nome de cada tipo na etiqueta: Entrega e Ação à mão; os tipos simples vêm de RECORD_KINDS. */
const KIND_LABEL: Record<string, string> = {
  delivery: "Entrega",
  pdi_goal: "Objetivo do PDI",
  pdi_action: "Ação do PDI",
  outcome: "Resultado",
  ...Object.fromEntries(RECORD_KINDS.map((k) => [k.kind, k.singular])),
};
/** Tipos de nome masculino (artigo "o"): "Apagado em" (o padrão é "Apagada em", de Entrega e Ação). */
const MASCULINE = new Set(["pdi_goal", "outcome", ...RECORD_KINDS.filter((k) => k.article === "o").map((k) => k.kind)]);
const TERM_LABEL: Record<string, string> = { short: "Curto prazo", medium: "Médio prazo", long: "Longo prazo" };

/** "Entrega" ou "Ação do PDI · Curto prazo" (docs/design/SYSTEM.md). */
function tagOf(item: TrashItem): string {
  const kind = KIND_LABEL[item.kind] ?? item.kind;
  const term = item.term ? TERM_LABEL[item.term] : undefined;
  return term ? `${kind} · ${term}` : kind;
}

type Props = {
  items: TrashItem[] | null;
  error: string | null;
  busyKey: string | null;
  onRestore: (item: TrashItem) => void;
};

const keyOf = (item: TrashItem) => `${item.kind}:${item.id}`;

function leaving(days: number): string {
  if (days <= 0) return "sai de vez na próxima vez que o sistema ligar";
  if (days === 1) return "sai de vez amanhã";
  return `sai de vez em ${days} dias`;
}

/** Tela Lixeira (ticket 101, protótipo C): do apagado mais recente ao mais antigo, com Restaurar. */
export function Trash({ items, error, busyKey, onRestore }: Props) {
  return (
    <section className="view on" aria-labelledby="h-lixeira">
      <h1 id="h-lixeira" className="title page-title" tabIndex={-1}>
        Lixeira
      </h1>
      <p className="meta">O que você apaga fica aqui por 30 dias. Depois disso sai de vez, sozinho.</p>
      {error ? (
        <p className="err-box">{error}</p>
      ) : items === null ? (
        <p className="meta">Carregando a Lixeira…</p>
      ) : items.length === 0 ? (
        <div className="empty-box">
          <p>
            <strong>A Lixeira está vazia.</strong>
          </p>
          <p className="meta">
            Quando você apagar uma Entrega ou uma Ação do PDI, ela fica aqui por 30 dias e pode ser restaurada.
          </p>
        </div>
      ) : (
        <ul className="entries" aria-label="Itens na Lixeira">
          {items.map((item) => {
            const days = daysLeftInTrash(item.deletedAt);
            return (
              <li key={keyOf(item)} className="entry">
                <div className="entry-body">
                  <span className="tipo">{tagOf(item)}</span>
                  <span className="entry-title">{item.title}</span>
                  <span className="meta">
                    {MASCULINE.has(item.kind) ? "Apagado" : "Apagada"} em {shortNumericDate(item.deletedAt)} ·{" "}
                    <span className={days <= 3 ? "soon" : undefined}>{leaving(days)}</span>
                  </span>
                </div>
                <div className="acts">
                  <button
                    type="button"
                    className="lnk"
                    data-rest={keyOf(item)}
                    aria-label={`Restaurar ${item.title}`}
                    disabled={busyKey === keyOf(item)}
                    onClick={() => onRestore(item)}
                  >
                    Restaurar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
