// Ticket 601a · Detalhe da Competência (#competencias/ID, docs/design/M6.md §2): níveis, Evidências (Entrega,
// Curso e Feedback, mais recente primeiro, sem a Lixeira) e, à parte, as Ações do PDI ligadas.
import { useCallback, useEffect, useState } from "react";
import { ApiError, competencyApi, type CompetencyDetail as Detail, type RecordItem } from "./api.ts";
import { CardMenu } from "./CardMenu.tsx";
import { levelsText, returnFocusTo, TYPE_LABEL } from "./competencyUi.tsx";
import { isoNumericDate } from "./format.ts";

const KIND: Record<string, { label: string; hash: string }> = {
  delivery: { label: "Entrega", hash: "entregas" },
  course: { label: "Curso", hash: "cursos" },
  feedback: { label: "Feedback", hash: "feedbacks" },
};
const TERM: Record<string, string> = { short: "Curto prazo", medium: "Médio prazo", long: "Longo prazo" };
const STATUS: Record<string, string> = { todo: "A fazer", doing: "Em andamento", done: "Concluída" };

type Props = {
  id: number;
  /** Muda quando a lista de Competências chega de novo (depois de editar): o detalhe busca outra vez. */
  version: unknown;
  /** Datas de conclusão dos Cursos em andamento não existem: o detalhe mostra "Em andamento". */
  inProgressCourses: ReadonlySet<number>;
  onEdit: (item: RecordItem) => void;
  onDelete: (item: RecordItem) => void;
};

export function CompetencyDetail({ id, version, inProgressCourses, onEdit, onDelete }: Props) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setDetail(await competencyApi.get(id));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Não foi possível carregar a Competência.");
    }
  }, [id]);
  // Ao voltar para a lista (pelo "← Competências" ou pelo menu), o foco cai no nome desta Competência.
  useEffect(() => returnFocusTo(id), [id]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: version só sinaliza que os dados mudaram.
  useEffect(() => {
    load();
  }, [load, version]);

  const back = (
    <a className="back lnk" href="#competencias">
      <span aria-hidden="true">←</span> Competências
    </a>
  );

  if (error && !detail) {
    return (
      <section className="view on" aria-labelledby="h-competencia">
        {back}
        <h1 id="h-competencia" className="title page-title" tabIndex={-1}>
          Competência
        </h1>
        <div className="err-box" role="alert">
          {error}{" "}
          <button type="button" className="lnk" onClick={load}>
            Tentar de novo
          </button>
        </div>
      </section>
    );
  }
  if (!detail) {
    return (
      <section className="view on">
        {back}
        <p className="meta" role="status">
          Carregando…
        </p>
      </section>
    );
  }

  const { evidences, actions } = detail;
  return (
    <section className="view on" aria-labelledby="h-competencia">
      {back}
      <div className="comp-head">
        <div>
          <h1 id="h-competencia" className="title page-title" tabIndex={-1}>
            {detail.name}
          </h1>
          <p>
            <span className="tag">{TYPE_LABEL[detail.type]}</span> <span className="meta">{levelsText(detail)}</span>
          </p>
        </div>
        <CardMenu
          label={`Opções da Competência ${detail.name}`}
          data={{ "data-redit": detail.id, "data-rdel": detail.id }}
          onEdit={() => onEdit(detail)}
          onDelete={() => onDelete(detail)}
        />
      </div>

      <h2 className="month-h own" id="h-evidencias">
        Evidências · {evidences.length}
      </h2>
      {evidences.length === 0 ? (
        <p className="empty">
          Nenhuma evidência ainda. Escolha esta Competência ao registrar uma Entrega, um Curso ou um Feedback.
        </p>
      ) : (
        <ul className="entries" aria-labelledby="h-evidencias">
          {evidences.map((e) => {
            const kind = KIND[e.kind] ?? { label: e.kind, hash: "" };
            const going = e.kind === "course" && inProgressCourses.has(e.id);
            return (
              <li key={`${e.kind}:${e.id}`} className="entry">
                <div className="entry-body">
                  <span className="tipo">{kind.label}</span>
                  <a className="entry-title" href={`#${kind.hash}`}>
                    {e.kind === "feedback" ? `“${e.title}”` : e.title}
                  </a>
                  {going ? (
                    <span className="meta">Em andamento</span>
                  ) : (
                    <time className="meta" dateTime={e.date}>
                      {isoNumericDate(e.date)}
                    </time>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {actions.length > 0 ? (
        <>
          <h2 className="month-h own" id="h-acoes-ligadas">
            Ações do PDI ligadas · {actions.length}
          </h2>
          <ul className="entries" aria-labelledby="h-acoes-ligadas">
            {actions.map((a) => (
              <li key={a.id} className="entry">
                <div className="entry-body">
                  <a className="entry-title" href="#pdi">
                    {a.title}
                  </a>
                  <span className="meta">
                    {TERM[a.term] ?? a.term} · {STATUS[a.status] ?? a.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
