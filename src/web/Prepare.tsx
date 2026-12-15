// Ticket 801 · Tela "Preparar 1:1" (docs/design/M8.md): período e, dele, as Entregas e os Feedbacks.
// Só lê. Período, frase e contas vêm do core (GET /api/prepare); a tela não faz conta de datas.
// 802 trouxe Cursos e Ações; 803, o botão "Copiar como texto" no cartão do período (só a área de transferência).
import { Fragment, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  type Prepare,
  type PrepareFeedback,
  type PreparePeriod,
  type PrepareQuery,
  prepareApi,
} from "./api.ts";
import { conversationLine, dayMonth, isoNumericDate } from "./format.ts";
import { prepareText } from "./prepareText.ts";

const PERIODS: { kind: PreparePeriod; label: string }[] = [
  { kind: "since-appraisal", label: "Desde a última Avaliação" },
  { kind: "last-3-months", label: "Últimos 3 meses" },
  { kind: "appraisal", label: "Uma Avaliação" },
  { kind: "dates", label: "Datas" },
];
const RELOAD_FAILED = "Não foi possível atualizar a lista. O que está na tela continua valendo.";
/** Motivos de uma opção desativada (801, D-02): cada botão desativado aponta para o seu. */
const NO_APPRAISAL = "Você ainda não tem Avaliação com a data “Até”.";
const NONE_ENDED = "Nenhuma Avaliação terminou antes de hoje.";
const NONE_DATED = "Nenhuma Avaliação tem as datas “De” e “Até”.";
/** Data inteira (D-01): enquanto o ano é digitado, o campo nativo já entrega 0001, 0019, 0199. */
const COMPLETE_DATE = /^[1-9]\d{3}-\d{2}-\d{2}$/;
/** 803 (docs/design/M8.md §4). */
const COPY_REFUSED = "O navegador não deixou copiar. O texto está abaixo, já selecionado: aperte Ctrl+C.";
const COPIED_MS = 2000;
const FB_CONTEXT: Record<string, string> = { one_on_one: "1:1", appraisal: "Avaliação", informal: "Informal" };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const TERM_NAME: Record<string, string> = { short: "Curto prazo", medium: "Médio prazo", long: "Longo prazo" };

/** O que o leitor de tela ouve ao trocar o período: as datas e as contas do core. */
function announcement(data: Prepare): string {
  const { deliveries, praises, improvements, courses, actions } = data.counts;
  return `${data.period.range}: ${[
    plural(deliveries, "Entrega", "Entregas"),
    plural(praises, "Elogio", "Elogios"),
    plural(improvements, "Ponto de melhoria", "Pontos de melhoria"),
    plural(courses, "Curso concluído", "Cursos concluídos"),
    plural(actions, "Ação feita", "Ações feitas"),
  ].join(", ")}.`;
}

/** Linhas de "Número ou métrica", uma pílula cada. */
const metricLines = (text: string | null) =>
  (text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

/** Cartão de grupo: h2 "Entregas · 4" e a frase do vazio (o grupo nunca some). */
function Group({
  id,
  title,
  count,
  empty,
  className,
  children,
  footer,
}: {
  id: string;
  title: string;
  count: number;
  empty: string;
  className?: string;
  children: ReactNode;
  /** 802: a linha de quem ficou de fora por não ter data (aparece também com o grupo vazio). */
  footer?: ReactNode;
}) {
  return (
    <section className={className ? `prep-group ${className}` : "prep-group"} aria-labelledby={id}>
      <h2 id={id}>
        {title} · {count}
      </h2>
      {count === 0 ? <p className="none">{empty}</p> : <ul className="prep-list">{children}</ul>}
      {footer}
    </section>
  );
}

/** Feedback no grupo (ordem do 706/707, sem a etiqueta de tipo): título, conversa, data, o que foi dito. */
function FeedbackItem({ f }: { f: PrepareFeedback }) {
  const line = conversationLine(f.context ? FB_CONTEXT[f.context] : undefined, f.giver);
  return (
    <li className="prep-item">
      {f.title ? <span className="prep-title">{f.title}</span> : null}
      {line ? <span className="meta prep-line">{line}</span> : null}
      <time className="meta prep-line" dateTime={f.date}>
        {isoNumericDate(f.date)}
      </time>
      <span className="prep-said">“{f.said}”</span>
    </li>
  );
}

export function PrepareView() {
  const [data, setData] = useState<Prepare | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [status, setStatus] = useState("");
  /** Opção marcada: null até a 1ª resposta (o padrão vem do core). */
  const [choice, setChoice] = useState<PreparePeriod | null>(null);
  const [appraisalId, setAppraisalId] = useState<string>("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const seq = useRef(0);
  const segRef = useRef<HTMLDivElement>(null);
  /** Depois de "Tentar de novo" dar certo, o foco vai para o período marcado (o botão some). */
  const focusPressed = useRef(false);
  const lastQuery = useRef<PrepareQuery>({});
  // 803: "✓ Copiado" por 2 s, o aviso ao leitor de tela e, se o navegador recusar, o texto para copiar à mão.
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const manualRef = useRef<HTMLTextAreaElement>(null);

  /** Busca o período. Só a resposta mais nova vale; se falhar, o que está na tela fica. */
  const load = useCallback(async (query: PrepareQuery, announce: boolean): Promise<boolean> => {
    const mine = ++seq.current;
    lastQuery.current = query;
    setBusy(true);
    try {
      const next = await prepareApi.get(query);
      if (mine !== seq.current) return false;
      setData(next);
      // O texto para copiar à mão era do período anterior.
      setManual(null);
      setFailed(false);
      setFieldError(null);
      setChoice((c) => c ?? next.period.kind);
      if (announce) setStatus(announcement(next));
      return true;
    } catch (err) {
      if (mine !== seq.current) return false;
      const fields = err instanceof ApiError ? Object.entries(err.fields) : [];
      const first = fields.find(([, message]) => message);
      if (first?.[1]) setFieldError({ field: first[0], message: first[1] });
      else setFailed(true);
      return false;
    } finally {
      if (mine === seq.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    load({}, false);
    // Sair da tela invalida a resposta que ainda vier (e o modo estrito do React monta duas vezes).
    return () => {
      seq.current++;
    };
  }, [load]);

  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  // Cópia recusada: o foco vai para o campo com o texto, todo selecionado.
  useEffect(() => {
    if (manual === null) return;
    manualRef.current?.focus();
    manualRef.current?.select();
  }, [manual]);

  /** Copia o que a tela mostra. O foco fica no botão; apertar de novo copia de novo. Não grava nada no servidor. */
  async function copy() {
    if (!data) return;
    const text = prepareText(data);
    try {
      if (!navigator.clipboard) throw new Error("sem área de transferência");
      await navigator.clipboard.writeText(text);
    } catch {
      setCopied(false);
      setManual(text);
      return;
    }
    setManual(null);
    setCopied(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
    // Mesma região do aviso do período. Limpa antes, para o leitor de tela anunciar de novo a cada cópia.
    setStatus("");
    window.setTimeout(() => setStatus("Texto copiado."), 50);
  }

  useEffect(() => {
    if (!focusPressed.current || failed || !data) return;
    focusPressed.current = false;
    segRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }, [data, failed]);

  const dated = data?.appraisals.filter((a) => a.from && a.to) ?? [];
  const disabled = (kind: PreparePeriod) =>
    (kind === "since-appraisal" && !data?.sinceAppraisalAvailable) || (kind === "appraisal" && dated.length === 0);
  const active = choice ?? data?.period.kind;
  // Sem nenhum "Até", uma linha só explica as duas opções (docs/design/M8.md §2); senão, cada uma tem o seu motivo.
  // O core diz se há Avaliação terminada antes de hoje; a tela só olha quais datas estão preenchidas.
  const anyEnd = data?.appraisals.some((a) => a.to) ?? false;
  const reasons: { id: string; text: string; kinds: PreparePeriod[] }[] = !data
    ? []
    : !anyEnd
      ? [{ id: "prep-no-ap", text: NO_APPRAISAL, kinds: ["since-appraisal", "appraisal"] }]
      : [
          ...(disabled("since-appraisal")
            ? [{ id: "prep-no-end", text: NONE_ENDED, kinds: ["since-appraisal" as const] }]
            : []),
          ...(disabled("appraisal") ? [{ id: "prep-no-dates", text: NONE_DATED, kinds: ["appraisal" as const] }] : []),
        ];
  const reasonOf = (kind: PreparePeriod) =>
    disabled(kind) ? reasons.find((r) => r.kinds.includes(kind))?.id : undefined;

  function pick(kind: PreparePeriod) {
    if (!data || kind === active || disabled(kind)) return;
    setChoice(kind);
    setFieldError(null);
    if (kind === "appraisal") {
      // Já vem escolhida a mais recente com datas (a lista vem do core, da mais recente para a mais antiga).
      const id = dated.some((a) => String(a.id) === appraisalId) ? appraisalId : String(dated[0]?.id ?? "");
      setAppraisalId(id);
      load({ period: "appraisal", appraisalId: Number(id) }, true);
    } else if (kind === "dates") {
      // Os campos chegam preenchidos com o período que está na tela.
      setFrom(data.period.from);
      setTo(data.period.to);
      load({ period: "dates", from: data.period.from, to: data.period.to }, true);
    } else {
      load({ period: kind }, true);
    }
  }

  function pickAppraisal(id: string) {
    setAppraisalId(id);
    load({ period: "appraisal", appraisalId: Number(id) }, true);
  }

  /** A lista muda quando a data fica completa (o campo nativo só entrega a data inteira). */
  function changeDate(field: "from" | "to", value: string) {
    const next = { from, to, [field]: value };
    if (field === "from") setFrom(value);
    else setTo(value);
    if (COMPLETE_DATE.test(next.from) && COMPLETE_DATE.test(next.to))
      load({ period: "dates", from: next.from, to: next.to }, true);
  }

  async function retry() {
    if (retrying) return;
    setRetrying(true);
    focusPressed.current = true;
    if (!(await load(lastQuery.current, true))) focusPressed.current = false;
    setRetrying(false);
  }

  const total = data ? Object.values(data.counts).reduce((sum, n) => sum + n, 0) : 0;
  const dateErr = fieldError && (fieldError.field === "from" || fieldError.field === "to") ? fieldError : null;
  const appraisalErr = fieldError?.field === "appraisalId" ? fieldError : null;

  const appraisalField = (
    <div className="prep-fields">
      <div className="prep-field">
        <label className="prep-lbl" htmlFor="prep-ap">
          Qual Avaliação?
        </label>
        <select
          id="prep-ap"
          name="preparar_avaliacao"
          value={appraisalId}
          aria-invalid={appraisalErr ? true : undefined}
          aria-describedby={appraisalErr ? "prep-ap-err" : undefined}
          onChange={(e) => pickAppraisal(e.target.value)}
        >
          {(data?.appraisals ?? []).map((a) => (
            <option key={a.id} value={String(a.id)} disabled={!a.from || !a.to}>
              {a.from && a.to
                ? `${a.cycle} · ${isoNumericDate(a.from)} a ${isoNumericDate(a.to)}`
                : `${a.cycle} (sem datas)`}
            </option>
          ))}
        </select>
      </div>
      {appraisalErr && (
        <p className="err prep-err" id="prep-ap-err" role="alert">
          {appraisalErr.message}
        </p>
      )}
    </div>
  );

  return (
    <section className="view on prep" aria-labelledby="h-preparar">
      <h1 id="h-preparar" className="title page-title" tabIndex={-1}>
        Preparar 1:1
      </h1>
      <p className="meta">Tudo de um período, para levar ao 1:1 ou à Avaliação.</p>
      {/* Aviso da troca de período (não da 1ª abertura): fica montado desde o início para o leitor de tela ouvir. */}
      <p className="sr" role="status">
        {status}
      </p>
      {data === null ? (
        failed ? (
          <div className="banner" role="alert">
            <span>Não foi possível carregar o período.</span>
            <button type="button" className="lnk" disabled={retrying} onClick={retry}>
              Tentar de novo
            </button>
          </div>
        ) : (
          <p className="meta">Carregando…</p>
        )
      ) : (
        <>
          <div className="prep-card">
            <p className="prep-label" id="prep-period-l">
              Período
            </p>
            {/* biome-ignore lint/a11y/useSemanticElements: seletor de botões (como o seletor de tipo do M6), não um formulário. */}
            <div ref={segRef} className="pdi-seg prep-seg" role="group" aria-labelledby="prep-period-l">
              {PERIODS.map((p) => (
                <Fragment key={p.kind}>
                  <button
                    type="button"
                    aria-pressed={active === p.kind}
                    aria-disabled={disabled(p.kind) || undefined}
                    aria-describedby={reasonOf(p.kind)}
                    onClick={() => pick(p.kind)}
                  >
                    {p.label}
                  </button>
                  {/* D-03: "Qual Avaliação?" vem logo depois do botão no HTML (é o próximo Tab); o CSS o mostra abaixo. */}
                  {p.kind === "appraisal" && active === "appraisal" && appraisalField}
                </Fragment>
              ))}
            </div>
            {reasons.map((r) => (
              <p key={r.id} className="meta prep-note" id={r.id}>
                {r.text}
              </p>
            ))}
            {active === "dates" && (
              <div className="prep-fields">
                <div className="prep-dates">
                  <div className="prep-field">
                    <label className="prep-lbl" htmlFor="prep-from">
                      De
                    </label>
                    <input
                      id="prep-from"
                      name="preparar_de"
                      type="date"
                      value={from}
                      aria-invalid={dateErr?.field === "from" ? true : undefined}
                      aria-describedby={dateErr ? "prep-date-err" : undefined}
                      onChange={(e) => changeDate("from", e.target.value)}
                    />
                  </div>
                  <div className="prep-field">
                    <label className="prep-lbl" htmlFor="prep-to">
                      Até
                    </label>
                    <input
                      id="prep-to"
                      name="preparar_ate"
                      type="date"
                      value={to}
                      aria-invalid={dateErr?.field === "to" ? true : undefined}
                      aria-describedby={dateErr ? "prep-date-err" : undefined}
                      onChange={(e) => changeDate("to", e.target.value)}
                    />
                  </div>
                </div>
                {dateErr && (
                  <p className="err prep-err" id="prep-date-err" role="alert">
                    {dateErr.message}
                  </p>
                )}
              </div>
            )}
            <p className="prep-phrase">{data.period.label}</p>
            {total === 0 && <p className="none">Nada registrado neste período. Tente um período maior.</p>}
            <div className="prep-copy">
              <button type="button" className="save prep-copy-btn" disabled={busy} onClick={copy}>
                {/* Os dois rótulos ocupam o mesmo lugar: a largura não muda ao trocar. */}
                <span className={copied ? "prep-copy-lbl off" : "prep-copy-lbl"} aria-hidden={copied || undefined}>
                  Copiar como texto
                </span>
                <span className={copied ? "prep-copy-lbl" : "prep-copy-lbl off"} aria-hidden={!copied || undefined}>
                  <span aria-hidden="true">✓</span> Copiado
                </span>
              </button>
            </div>
            {manual !== null && (
              <div className="prep-manual">
                <p className="prep-refused" role="alert">
                  {COPY_REFUSED}
                </p>
                <label className="prep-lbl" htmlFor="prep-manual">
                  Texto para copiar
                </label>
                <textarea id="prep-manual" ref={manualRef} readOnly rows={12} value={manual} />
              </div>
            )}
            {failed && (
              <div className="banner" role="alert">
                <span>{RELOAD_FAILED}</span>
                <button type="button" className="lnk" disabled={retrying} onClick={retry}>
                  Tentar de novo
                </button>
              </div>
            )}
          </div>
          <div className="prep-groups" aria-busy={busy || undefined}>
            <Group
              id="h-prep-ent"
              className="prep-wide"
              title="Entregas"
              count={data.counts.deliveries}
              empty="Nenhuma Entrega neste período."
            >
              {data.deliveries.map((d) => (
                <li key={d.id} className="prep-item prep-delivery">
                  <time className="prep-day" dateTime={d.date}>
                    {dayMonth(d.date)}
                  </time>
                  <div className="prep-body">
                    <span className="prep-title">{d.title}</span>
                    {d.result ? (
                      <p className="entry-result">Resultado: {d.result}</p>
                    ) : (
                      <p className="meta prep-line">Sem Resultado escrito.</p>
                    )}
                    {metricLines(d.resultMetric).length > 0 && (
                      <ul className="prep-metrics" aria-label="Números ou métricas">
                        {metricLines(d.resultMetric).map((m, i) => (
                          // biome-ignore lint/suspicious/noArrayIndexKey: linhas de texto podem repetir; a ordem é fixa.
                          <li key={i} className="metric">
                            {m}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              ))}
            </Group>
            <Group id="h-prep-elo" title="Elogios" count={data.counts.praises} empty="Nenhum Elogio neste período.">
              {data.praises.map((f) => (
                <FeedbackItem key={f.id} f={f} />
              ))}
            </Group>
            <Group
              id="h-prep-pm"
              title="Pontos de melhoria"
              count={data.counts.improvements}
              empty="Nenhum Ponto de melhoria neste período."
            >
              {data.improvements.map((f) => (
                <FeedbackItem key={f.id} f={f} />
              ))}
            </Group>
            <Group
              id="h-prep-cur"
              title="Cursos concluídos"
              count={data.counts.courses}
              empty="Nenhum Curso concluído neste período."
              footer={
                data.coursesWithoutDate > 0 && (
                  <p className="meta prep-out">
                    {data.coursesWithoutDate === 1
                      ? "1 Curso concluído sem data ficou de fora."
                      : `${data.coursesWithoutDate} Cursos concluídos sem data ficaram de fora.`}{" "}
                    <a className="prep-go" href="#cursos">
                      Abrir Cursos →
                    </a>
                  </p>
                )
              }
            >
              {data.courses.map((c) => (
                <li key={c.id} className="prep-item">
                  <span className="prep-title">{c.name}</span>
                  <span className="meta prep-line">
                    {c.institution ? `${c.institution} · ` : ""}
                    <time dateTime={c.completedOn}>{isoNumericDate(c.completedOn)}</time>
                  </span>
                </li>
              ))}
            </Group>
            <Group
              id="h-prep-acao"
              title="Ações feitas"
              count={data.counts.actions}
              empty="Nenhuma Ação do PDI feita neste período."
              footer={
                data.actionsWithoutDate > 0 && (
                  <p className="meta prep-out">
                    {data.actionsWithoutDate === 1
                      ? "1 Ação feita sem data ficou de fora."
                      : `${data.actionsWithoutDate} Ações feitas sem data ficaram de fora.`}
                  </p>
                )
              }
            >
              {data.actions.map((a) => (
                <li key={a.id} className="prep-item">
                  <span className="prep-title">{a.title}</span>
                  <span className="meta prep-line">
                    Objetivo: {a.goalText} · {TERM_NAME[a.term]} · feita em{" "}
                    <time dateTime={a.doneOn}>{isoNumericDate(a.doneOn)}</time>
                  </span>
                </li>
              ))}
            </Group>
          </div>
        </>
      )}
    </section>
  );
}
