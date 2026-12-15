import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  type Dashboard,
  type MonthItemKind,
  type MonthSummary,
  type PdiAction,
  type PdiSummary,
  type PdiTerm,
  pdiApi,
  type RecentFeedback,
} from "./api.ts";
import { conversationLine, isoNumericDate } from "./format.ts";

type Props = {
  dashboard: Dashboard | null;
  year: number;
  error: string | null;
  onToast: (text: string) => void;
  /** Busca o Painel de novo (o App guarda os dados). deliveries: false se o Painel não veio. */
  onChanged: () => Promise<{ deliveries: boolean }>;
  /** Troca o ano do Painel (o App busca de novo). */
  onYear: (year: number) => void | Promise<void>;
  /** 602: "Registrar Avaliação" do cartão vazio abre a gaveta já nesse tipo. */
  onRegisterAppraisal: () => void;
};

/** Nome do prazo: botão do seletor, legenda e meta do checklist (docs/design/SYSTEM.md). */
const TERMS: Record<PdiTerm, { short: string; name: string }> = {
  short: { short: "Curto", name: "Curto prazo" },
  medium: { short: "Médio", name: "Médio prazo" },
  long: { short: "Longo", name: "Longo prazo" },
};
const TERM_ORDER: PdiTerm[] = ["short", "medium", "long"];
const RELOAD_FAILED =
  "Não foi possível atualizar a lista. O que está na tela continua valendo. Os números do topo podem estar desatualizados.";

/** Contador do Painel: role="group" com o rótulo como nome acessível. */
function Counter({ id, label, value }: { id: string; label: string; value: number | null | undefined }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: contador não é formulário; o grupo só dá o rótulo como nome (contrato dos testes 001).
    <div className="kpi" role="group" aria-labelledby={id}>
      <div className="n">
        <Value value={value === undefined || value === null ? value : new Intl.NumberFormat("pt-BR").format(value)} />
      </div>
      <div className="l" id={id}>
        {label}
      </div>
    </div>
  );
}

/** Número do contador: undefined carregando, null sem dado ("—"). */
function Value({ value }: { value: string | null | undefined }) {
  if (value === undefined) return <span className="skel" aria-hidden="true" />;
  if (value === null)
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="sr">sem dados ainda</span>
      </>
    );
  return <>{value}</>;
}

/** Contador "Progresso do PDI": % do prazo escolhido, barra deitada e seletor Curto | Médio | Longo. */
function PdiCounter({ pdi }: { pdi: PdiSummary | null | undefined }) {
  // Abre sempre em Curto prazo (decisão do PM).
  const [term, setTerm] = useState<PdiTerm>("short");
  const block = pdi?.blocks.find((b) => b.term === term);
  const hasActions = block?.progress !== null && block?.progress !== undefined;
  const percent = hasActions ? Math.round((block.progress ?? 0) * 100) : 0;

  return (
    // biome-ignore lint/a11y/useSemanticElements: mesmo contrato dos outros contadores (o rótulo é o nome do grupo).
    <div className="kpi" role="group" aria-labelledby="k-pdi">
      <div className="n">
        <Value value={pdi === undefined ? undefined : hasActions ? `${percent}%` : null} />
        {hasActions && (
          <span className="kpi-sub">
            {" "}
            {block.done} de {block.total} {block.total === 1 ? "ação" : "ações"}
          </span>
        )}
      </div>
      <div className="l" id="k-pdi">
        Progresso do PDI · {TERMS[term].name.toLowerCase()}
      </div>
      {pdi &&
        (hasActions ? (
          <div
            className="kpi-bar"
            role="progressbar"
            aria-label={`Progresso do PDI no ${TERMS[term].name.toLowerCase()}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <i style={{ width: `${percent}%` }} />
          </div>
        ) : (
          <a className="kpi-go" href="#pdi">
            Nenhuma Ação neste prazo · Abrir o PDI →
          </a>
        ))}
      {pdi && (
        // biome-ignore lint/a11y/useSemanticElements: seletor segmentado de botões, não um formulário.
        <div className="pdi-seg pseg" role="group" aria-label="Escolher o prazo do PDI">
          {TERM_ORDER.map((t) => (
            <button
              key={t}
              type="button"
              aria-label={TERMS[t].name}
              aria-pressed={term === t}
              onClick={() => setTerm(t)}
            >
              {TERMS[t].short}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Checklist "O que fazer": as Ações não feitas que o core manda, na ordem dele. Marcar conta como Feita. */
function Todo({
  pdi,
  stale,
  onToast,
  onChanged,
}: { pdi: PdiSummary | null | undefined; stale: boolean } & Pick<Props, "onToast" | "onChanged">) {
  const [saving, setSaving] = useState<number | null>(null);
  // Ticket 202 (R8): Ações já gravadas como Feitas enquanto o recarregar falha. Saem da lista na tela até vir a nova.
  const [doneIds, setDoneIds] = useState<number[]>([]);
  const [retrying, setRetrying] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a lista nova do core zera o que a tela escondeu.
  useEffect(() => setDoneIds([]), [pdi]);
  const todo = pdi ? pdi.todo.filter((a) => !doneIds.includes(a.id)) : [];
  const root = useRef<HTMLElement>(null);
  /** Posição da caixa marcada: depois da lista nova, o foco vai para a caixa que ficou no lugar dela. */
  const focusAt = useRef<number | null>(null);

  // Espera a lista nova e as caixas voltarem a ficar ativas (caixa desativada não recebe foco).
  useEffect(() => {
    if (focusAt.current === null || !pdi || saving !== null) return;
    const index = focusAt.current;
    focusAt.current = null;
    const boxes = root.current?.querySelectorAll<HTMLElement>("input[type=checkbox]") ?? [];
    (boxes[index] ?? boxes[boxes.length - 1] ?? document.getElementById("h-chk"))?.focus();
  }, [pdi, saving]);

  async function markDone(action: PdiAction, index: number) {
    if (saving !== null) return;
    setSaving(action.id);
    try {
      await pdiApi.updateAction(action.id, { status: "done" });
    } catch (err) {
      setSaving(null);
      onToast(err instanceof ApiError ? err.message : "Não foi possível marcar a Ação como Feita.");
      return;
    }
    focusAt.current = index;
    setDoneIds((ids) => [...ids, action.id]);
    onToast(`Ação “${action.title}” marcada como Feita.`);
    await onChanged();
    setSaving(null);
  }

  async function retry() {
    if (retrying) return;
    setRetrying(true);
    const { deliveries } = await onChanged();
    setRetrying(false);
    if (deliveries) {
      onToast("Lista atualizada.");
      document.getElementById("h-chk")?.focus();
    }
  }

  return (
    <section ref={root} className="todo" aria-labelledby="h-chk">
      <h2 id="h-chk" tabIndex={-1}>
        O que fazer
      </h2>
      {stale && (
        <div className="banner" role="alert">
          <span>{RELOAD_FAILED}</span>
          <button type="button" className="lnk" disabled={retrying} onClick={retry}>
            Tentar de novo
          </button>
        </div>
      )}
      {pdi === undefined ? (
        <p className="meta">Carregando…</p>
      ) : pdi === null ? null : pdi.actionCount === 0 ? (
        <p className="none">Seu PDI ainda não tem Ações. Abra o PDI e escreva a primeira.</p>
      ) : todo.length === 0 ? (
        <p className="none">Nenhuma Ação pendente. Tudo em dia.</p>
      ) : (
        <>
          <ul className="chks" aria-label="Ações do PDI a fazer">
            {todo.map((action, index) => (
              <li key={action.id}>
                <label className={action.overdue ? "chk late" : "chk"}>
                  <input
                    type="checkbox"
                    name="acao_feita"
                    checked={saving === action.id}
                    disabled={saving !== null}
                    aria-describedby={`chk-meta-${action.id}`}
                    onChange={() => markDone(action, index)}
                  />
                  <span>
                    <span className="chk-title">{action.title}</span>
                    <span className="meta" id={`chk-meta-${action.id}`}>
                      {action.overdue && <span className="tipo t-late">Atrasada</span>} {TERMS[action.term].name} ·{" "}
                      {action.dueDate ? `até ${isoNumericDate(action.dueDate)}` : "sem prazo"}
                    </span>
                    <span className="pdi-chip" title={action.goalText}>
                      Objetivo: {action.goalText}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {pdi.pendingCount > pdi.todo.length && (
            <p className="meta">
              Mostrando {pdi.todo.length} de {pdi.pendingCount} Ações pendentes.
            </p>
          )}
        </>
      )}
      <a className="more" href="#pdi">
        Abrir o PDI →
      </a>
    </section>
  );
}

const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];
const KIND_LABEL: Record<MonthItemKind, string> = {
  delivery: "Entrega",
  feedback: "Feedback",
  course: "Curso",
};
const FB_CONTEXT: Record<string, string> = { one_on_one: "1:1", appraisal: "Avaliação", informal: "Informal" };
/** 704: "1:1 com Ana" numa linha só. */
const line = (f: RecentFeedback) => conversationLine(f.context ? FB_CONTEXT[f.context] : undefined, f.giver);
const FB_LABEL = { praise: "Elogio", improvement: "Ponto de melhoria" } as const;
const MONTHS_STALE = "Não foi possível atualizar os meses. O que está na tela pode estar desatualizado.";

/** Corta o texto num tamanho curto para a lista (sem quebrar no meio da palavra quando der). */
function excerpt(text: string, max = 120): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

function monthName(month: number): string {
  return MONTHS[month - 1] ?? "";
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Seu ano, mês a mês": seletor de ano, 12 blocos e a lista do mês escolhido (ticket 403). */
function MonthGrid({
  months,
  year,
  stale,
  onYear,
}: {
  months: MonthSummary[] | null | undefined;
  year: number;
  stale: boolean;
  onYear: Props["onYear"];
}) {
  const [open, setOpen] = useState<number | null>(null);
  // Trocar de ano fecha o mês aberto.
  // biome-ignore lint/correctness/useExhaustiveDependencies: só o ano zera a escolha.
  useEffect(() => setOpen(null), [year]);
  const now = new Date();
  const currentMonth = now.getFullYear() === year ? now.getMonth() + 1 : null;
  const chosen = open === null ? undefined : months?.find((m) => m.month === open);

  return (
    <section className="year" aria-labelledby="h-ano">
      <div className="yearbar">
        <h2 id="h-ano">Seu ano, mês a mês</h2>
        {/* biome-ignore lint/a11y/useSemanticElements: seletor de botões, não um formulário. */}
        <div className="yr" role="group" aria-label="Ano">
          <button type="button" aria-label="Ano anterior" onClick={() => onYear(year - 1)}>
            ‹
          </button>
          <strong aria-live="polite">{year}</strong>
          <button type="button" aria-label="Próximo ano" onClick={() => onYear(year + 1)}>
            ›
          </button>
        </div>
      </div>
      {stale && <p className="months-warn">{MONTHS_STALE}</p>}
      {months === undefined ? (
        <p className="meta">Carregando…</p>
      ) : months === null ? null : (
        <>
          <div className="months">
            {months.map((m) => (
              <button
                key={m.month}
                type="button"
                className={`m${m.total === 0 ? " empty" : ""}${m.month === currentMonth ? " now" : ""}`}
                aria-pressed={open === m.month}
                onClick={() => setOpen(open === m.month ? null : m.month)}
              >
                <span className="mn">{monthName(m.month).slice(0, 3)}</span>
                <span className="tot">
                  <b>{m.total}</b> {m.total === 1 ? "registro" : "registros"}
                </span>
                <span className="bd">
                  {plural(m.deliveries, "entrega", "entregas")} · {plural(m.feedbacks, "feedback", "feedbacks")}
                  <br />
                  {plural(m.courses, "curso", "cursos")}
                </span>
              </button>
            ))}
          </div>
          <div className="detail" aria-live="polite">
            {chosen ? (
              <>
                <strong>
                  {monthName(chosen.month)} de {year}
                </strong>
                {chosen.items.length === 0 ? (
                  <p className="none">Nada registrado neste mês.</p>
                ) : (
                  <ul aria-label={`Registros de ${monthName(chosen.month)} de ${year}`}>
                    {chosen.items.map((item) => (
                      <li key={`${item.kind}-${item.id}`}>
                        <span className="tipo">{KIND_LABEL[item.kind]}</span> <span>{excerpt(item.text)}</span>{" "}
                        <span className="meta">{isoNumericDate(item.date)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="meta">Clique em um mês para ver o que aconteceu nele.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** Ticket 602 · Cartão "Última Avaliação" no topo da lateral: ciclo e conceito, ou o convite a registrar. */
function LastAppraisal({
  last,
  onRegister,
}: {
  last: Dashboard["lastAppraisal"] | null | undefined;
  onRegister: () => void;
}) {
  return (
    <section className="last-ap" aria-labelledby="h-ap">
      <h2 id="h-ap">Última Avaliação</h2>
      {last === undefined ? (
        <p className="meta">Carregando…</p>
      ) : last === null ? (
        <>
          <p className="none">Nenhuma Avaliação ainda.</p>
          <button type="button" className="ghost" onClick={onRegister}>
            Registrar Avaliação
          </button>
        </>
      ) : (
        <>
          <p className="ap-cycle">{last.cycle}</p>
          <p className="meta">{last.grade ? `Conceito: ${last.grade}` : "Sem conceito"}</p>
          <a className="more" href="#avaliacoes">
            Ver Avaliações →
          </a>
        </>
      )}
    </section>
  );
}

/** Aside "Feedbacks recentes": os 5 mais novos, sem filtro de ano (ticket 403). */
function RecentFeedbacks({ items }: { items: RecentFeedback[] | null | undefined }) {
  return (
    <section className="recent-fb" aria-labelledby="h-fb">
      <h2 id="h-fb">Feedbacks recentes</h2>
      {items === undefined ? (
        <p className="meta">Carregando…</p>
      ) : items === null ? null : items.length === 0 ? (
        <p className="none">Nenhum Feedback ainda.</p>
      ) : (
        <ul className="fb" aria-label="Feedbacks recentes">
          {items.map((f) => (
            <li key={f.id}>
              <span className={f.type === "improvement" ? "tag tag-imp" : "tag"}>{FB_LABEL[f.type]}</span>
              {f.title ? <strong className="fb-title">{f.title}</strong> : null}
              {line(f) ? <span className="meta">{line(f)}</span> : null}
              <span className="meta">{isoNumericDate(f.date)}</span>
              <q>{excerpt(f.said, 140)}</q>
            </li>
          ))}
        </ul>
      )}
      <a className="more" href="#feedbacks">
        Ver todos os Feedbacks →
      </a>
    </section>
  );
}

export function Panel({ dashboard, year, error, onToast, onChanged, onYear, onRegisterAppraisal }: Props) {
  // Feedbacks e Cursos concluídos: contas do core, sem ano (201 e 202, R5/R6). Entregas seguem o ano.
  // Ticket 202 (R8): se recarregar falha com dados já na tela, eles ficam e o checklist mostra o aviso.
  const stale = error !== null && dashboard !== null;
  const shown = error && !dashboard ? null : dashboard;
  const deliveries = shown === null ? null : shown?.counters.deliveries;
  const feedbacks = shown === null ? null : shown?.counters.feedbacks;
  const courses = shown === null ? null : shown?.counters.coursesCompleted;
  const pdi = shown === null ? null : shown?.pdi;
  return (
    <section className="view on" aria-labelledby="h-painel">
      <h1 id="h-painel" className="sr">
        Painel
      </h1>
      <div className="kpis">
        <Counter id="k-ent" label={`Entregas registradas em ${year}`} value={deliveries} />
        <PdiCounter pdi={pdi} />
        <Counter id="k-fb" label="Feedbacks registrados" value={feedbacks} />
        <Counter id="k-cur" label="Cursos concluídos" value={courses} />
      </div>
      <div className="dash">
        <div>
          {error && !stale && <p className="err-box">{error}</p>}
          <MonthGrid
            months={shown === null ? null : shown?.months}
            year={shown?.year ?? year}
            stale={stale}
            onYear={onYear}
          />
          <a className="more" href="#entregas">
            Ver todas as Entregas →
          </a>
        </div>
        <aside aria-label="Lateral do Painel">
          <LastAppraisal last={shown === null ? undefined : shown?.lastAppraisal} onRegister={onRegisterAppraisal} />
          <RecentFeedbacks items={shown === null ? null : shown?.recentFeedbacks} />
          <Todo pdi={pdi} stale={stale} onToast={onToast} onChanged={onChanged} />
        </aside>
      </div>
    </section>
  );
}
