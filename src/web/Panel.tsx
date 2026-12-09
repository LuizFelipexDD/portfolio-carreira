import type { Dashboard } from "./api.ts";

type Props = { dashboard: Dashboard | null; year: number; error: string | null };

/** Contador do Painel: role="group" com o rótulo como nome acessível. */
function Counter({ id, label, value }: { id: string; label: string; value: number | null | undefined }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: contador não é formulário; o grupo só dá o rótulo como nome (contrato dos testes 001).
    <div className="kpi" role="group" aria-labelledby={id}>
      <div className="n">
        {value === undefined ? (
          <span className="skel" aria-hidden="true" />
        ) : value === null ? (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr">sem dados ainda</span>
          </>
        ) : (
          new Intl.NumberFormat("pt-BR").format(value)
        )}
      </div>
      <div className="l" id={id}>
        {label}
      </div>
    </div>
  );
}

export function Panel({ dashboard, year, error }: Props) {
  // Só o contador de Entregas tem dado no M0. Os outros mostram "—", sem número inventado.
  const deliveries = error ? null : dashboard?.counters.deliveries;
  return (
    <section className="view on" aria-labelledby="h-painel">
      <h1 id="h-painel" className="sr">
        Painel
      </h1>
      <div className="kpis">
        <Counter id="k-ent" label={`Entregas registradas em ${year}`} value={deliveries} />
        <Counter id="k-pdi" label="Progresso do PDI" value={null} />
        <Counter id="k-fb" label={`Feedbacks em ${year}`} value={null} />
        <Counter id="k-cur" label={`Cursos concluídos em ${year}`} value={null} />
      </div>
      {error && <p className="err-box">{error}</p>}
      <a className="more" href="#entregas">
        Ver todas as Entregas →
      </a>
    </section>
  );
}
