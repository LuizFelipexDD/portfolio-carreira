// Tela PDI (tickets 102 e 302): 3 prazos, cada um com vários Objetivos e cada Ação debaixo de 1 Objetivo.
// Progresso, atrasada e ordem vêm prontos do core. Protótipo: docs/design/prototypes/M3.
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  type Pdi,
  type PdiAction,
  type PdiBlock,
  type PdiGoalView,
  type PdiStatus,
  type PdiTerm,
  pdiApi,
  recordsApi,
} from "./api.ts";
import { CardMenu } from "./CardMenu.tsx";
import { ConfirmDelete } from "./ConfirmDelete.tsx";
import { isoNumericDate } from "./format.ts";

const TERMS: Record<PdiTerm, { name: string; range: string; question: string; word: string }> = {
  short: {
    name: "Curto prazo",
    range: "até 6 meses",
    question: "Onde você quer chegar em até 6 meses?",
    word: "curto",
  },
  medium: {
    name: "Médio prazo",
    range: "6 a 18 meses",
    question: "Onde você quer chegar entre 6 e 18 meses?",
    word: "médio",
  },
  long: {
    name: "Longo prazo",
    range: "mais de 18 meses",
    question: "Onde você quer chegar em mais de 18 meses?",
    word: "longo",
  },
};

const STATUSES: [PdiStatus, string][] = [
  ["todo", "A fazer"],
  ["doing", "Em andamento"],
  ["done", "Feita"],
];

const MESSAGES = {
  title: "Escreva um título para a Ação.",
  dueDate: "Escolha o prazo.",
  goal: "Escreva o Objetivo.",
  goalTooLong: "O Objetivo pode ter até 500 caracteres.",
} as const;
const GOAL_MAX = 500;
const LOAD_ERROR = "Não foi possível carregar o PDI.";

const messageOf = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);
const fieldsOf = (err: unknown): Record<string, string | undefined> =>
  err instanceof ApiError ? (err.fields as Record<string, string | undefined>) : {};
/** Conta como o core: caracteres visíveis (pontos de código), não unidades UTF-16. */
const visibleLength = (text: string) => [...text].length;
const percentOf = (progress: number | null) => (progress === null ? 0 : Math.round(progress * 100));
const countText = (done: number, total: number, progress: number | null) =>
  `${done} de ${total} ${total === 1 ? "ação feita" : "ações feitas"} (${percentOf(progress)}%)`;

/** id null: criando. goalId: Objetivo já escolhido quando a Ação nasce pelo botão de dentro do Objetivo. */
type Editing =
  | { kind: "goal"; term: PdiTerm; id: number | null }
  | { kind: "action"; term: PdiTerm; id: number | null; goalId?: number }
  | null;

type ToDelete = { kind: "action"; action: PdiAction } | { kind: "goal"; goal: PdiGoalView } | null;

/** onModalChange: avisa o App quando a confirmação abre ou fecha, para o topo e o menu também ficarem inert.
 *  onChanged: o load() do App, chamado depois de toda gravação que deu certo, para o Painel não depender de F5 (ticket 301). */
type Props = { onToast: (text: string) => void; onModalChange?: (open: boolean) => void; onChanged?: () => unknown };

export function PdiView({ onToast, onModalChange, onChanged }: Props) {
  const [pdi, setPdi] = useState<Pdi | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [toDelete, setToDeleteState] = useState<ToDelete>(null);
  const [busy, setBusy] = useState(false);
  /** Ticket 401: Ações abertas. Fica aqui para sobreviver à edição e ao recarregar os dados; não vai para o F5. */
  const [openActs, setOpenActs] = useState<ReadonlySet<number>>(() => new Set());
  const toggleAct = useCallback((id: number) => {
    setOpenActs((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const root = useRef<HTMLElement>(null);
  /** Para onde o foco vai depois da próxima renderização (seletor dentro da tela). */
  const focusNext = useRef<string | null>(null);

  // Mesma renderização para a tela e o App: o foco só volta quando nada mais está inert.
  const setToDelete = useCallback(
    (target: ToDelete) => {
      setToDeleteState(target);
      onModalChange?.(target !== null);
    },
    [onModalChange],
  );

  useEffect(() => () => onModalChange?.(false), [onModalChange]);

  const load = useCallback(async () => {
    try {
      setPdi(await pdiApi.get());
      setLoadError(null);
    } catch (err) {
      setLoadError(messageOf(err, LOAD_ERROR));
    }
  }, []);

  const changed = useRef(onChanged);
  changed.current = onChanged;
  /** Único lugar depois de gravar: avisa o App (o Painel) e recarrega a tela. Falha do App vira o aviso dele. */
  const reload = useCallback(async () => {
    changed.current?.();
    await load();
  }, [load]);

  useEffect(() => {
    load();
    // A IA pode mudar os dados por fora: ao voltar o foco à janela, busca de novo (ADR 0004).
    const onFocus = () => load();
    addEventListener("focus", onFocus);
    return () => removeEventListener("focus", onFocus);
  }, [load]);

  useEffect(() => {
    if (!focusNext.current) return;
    const target = root.current?.querySelector<HTMLElement>(focusNext.current);
    target?.focus();
    if (target && document.activeElement === target) focusNext.current = null;
  });

  const stopEditing = (focus: string) => {
    focusNext.current = focus;
    setEditing(null);
  };

  async function saveGoal(term: PdiTerm, id: number | null, text: string): Promise<string | null> {
    let savedId: number;
    try {
      savedId = id === null ? (await pdiApi.createGoal({ term, text })).id : (await pdiApi.updateGoal(id, text)).id;
    } catch (err) {
      return fieldsOf(err).text ?? messageOf(err, "Não foi possível salvar o Objetivo.");
    }
    await reload();
    stopEditing(`[data-eg="${savedId}"]`);
    onToast(id === null ? "Objetivo criado." : "Objetivo salvo.");
    return null;
  }

  async function saveAction(
    id: number | null,
    goalId: number,
    title: string,
    dueDate: string,
    competencyId: number | null,
  ) {
    let saved: PdiAction;
    try {
      saved =
        id === null
          ? await pdiApi.createAction({ goalId, title, dueDate, competencyId })
          : await pdiApi.updateAction(id, { goalId, title, dueDate, competencyId });
    } catch (err) {
      const fields = fieldsOf(err);
      return (
        fields.title ??
        fields.dueDate ??
        fields.goalId ??
        fields.competencyId ??
        messageOf(err, "Não foi possível salvar a Ação.")
      );
    }
    await reload();
    // Ação nova nasce recolhida: o foco vai para o título dela, que é visível. Editada continua aberta.
    stopEditing(id === null ? `[data-toggle="${saved.id}"]` : `[data-edit="${saved.id}"]`);
    onToast(id === null ? "Ação criada como A fazer." : "Ação atualizada.");
    return null;
  }

  async function setStatus(action: PdiAction, status: PdiStatus) {
    if (action.status === status) return;
    try {
      await pdiApi.updateAction(action.id, { status });
    } catch (err) {
      onToast(messageOf(err, "Não foi possível mudar a situação."));
      return;
    }
    await reload();
    if (status === "done") onToast("Ação marcada como Feita.");
  }

  const cancelDelete = useCallback(() => {
    if (toDelete?.kind === "action") focusNext.current = `[data-del="${toDelete.action.id}"]`;
    if (toDelete?.kind === "goal") focusNext.current = `[data-dg="${toDelete.goal.id}"]`;
    setToDelete(null);
  }, [toDelete, setToDelete]);

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      if (toDelete.kind === "action") await pdiApi.removeAction(toDelete.action.id);
      else await pdiApi.removeGoal(toDelete.goal.id);
    } catch (err) {
      onToast(messageOf(err, "Não foi possível apagar."));
      setBusy(false);
      return;
    }
    if (toDelete.kind === "action") {
      if (editing?.kind === "action" && editing.id === toDelete.action.id) setEditing(null);
      focusNext.current = `[data-nag="${toDelete.action.goalId}"]`;
    } else {
      if (editing !== null && editing.term === toDelete.goal.term) setEditing(null);
      focusNext.current = `[data-ng="${toDelete.goal.term}"]`;
    }
    setToDelete(null);
    setBusy(false);
    await reload();
    onToast(toDelete.kind === "action" ? "Ação apagada." : "Objetivo apagado. Ele e as suas Ações estão na Lixeira.");
  }

  const empty = !!pdi?.blocks.every((b) => b.goals.length === 0);

  return (
    <section ref={root} className="view on" aria-labelledby="h-pdi">
      <div inert={toDelete !== null}>
        <h1 id="h-pdi" className="title page-title" tabIndex={-1}>
          Seu PDI
        </h1>
        <p className="meta">
          {empty
            ? "Comece escrevendo onde você quer chegar em cada prazo. Depois, as Ações para chegar lá."
            : "Cada prazo reúne os seus Objetivos; cada Ação fica debaixo do seu Objetivo."}
        </p>
        {loadError ? (
          <p className="err-box">{loadError}</p>
        ) : pdi === null ? (
          <p className="meta">Carregando o PDI…</p>
        ) : (
          <div className="pdi-lanes">
            {pdi.blocks.map((block) => (
              <Lane
                key={block.term}
                block={block}
                editing={editing}
                onEdit={setEditing}
                onCancel={stopEditing}
                onSaveGoal={saveGoal}
                onSaveAction={saveAction}
                onStatus={setStatus}
                onDelete={setToDelete}
                openActs={openActs}
                onToggle={toggleAct}
              />
            ))}
          </div>
        )}
      </div>
      <ConfirmDelete
        target={
          toDelete === null
            ? null
            : toDelete.kind === "action"
              ? { what: "a Ação do PDI", title: toDelete.action.title }
              : { what: "o Objetivo", title: toDelete.goal.text }
        }
        note={toDelete?.kind === "goal" ? goalDeleteNote(toDelete.goal) : undefined}
        busy={busy}
        onCancel={cancelDelete}
        onConfirm={confirmDelete}
      />
    </section>
  );
}

/** As Ações ativas vão junto para a Lixeira e voltam juntas ao restaurar (regra 5). */
function goalDeleteNote(goal: PdiGoalView): string | undefined {
  const n = goal.actions.length;
  if (n === 0) return undefined;
  return n === 1 ? "A 1 Ação dele vai junto e volta junto." : `As ${n} Ações dele vão junto e voltam juntas.`;
}

type LaneProps = {
  block: PdiBlock;
  editing: Editing;
  onEdit: (editing: Editing) => void;
  onCancel: (focus: string) => void;
  onSaveGoal: (term: PdiTerm, id: number | null, text: string) => Promise<string | null>;
  onSaveAction: (
    id: number | null,
    goalId: number,
    title: string,
    dueDate: string,
    competencyId: number | null,
  ) => Promise<string | null>;
  onStatus: (action: PdiAction, status: PdiStatus) => void;
  onDelete: (target: ToDelete) => void;
  openActs: ReadonlySet<number>;
  onToggle: (id: number) => void;
};

function Lane(props: LaneProps) {
  const { block, editing, onEdit, onCancel, onSaveGoal } = props;
  const { term, goals, progress, done = 0, total = 0 } = block;
  const info = TERMS[term];
  const labelId = `pdi-lane-${term}`;
  const mine = editing?.term === term ? editing : null;
  const creatingGoal = mine?.kind === "goal" && mine.id === null;

  return (
    <section className="pdi-lane" aria-labelledby={labelId}>
      <div className="pdi-sum">
        <div className="pdi-when" id={labelId}>
          {info.name} · {info.range}
        </div>
        <p className="meta pdi-count">
          {goals.length} {goals.length === 1 ? "Objetivo" : "Objetivos"}
          {total > 0 ? ` · ${countText(done, total, progress)}` : ""}
        </p>
        {total > 0 && <ProgressBar label={`Progresso do ${info.word} prazo`} progress={progress} />}
      </div>

      {goals.length === 0 && !creatingGoal && <p className="pdi-empty">Nenhum Objetivo ainda. {info.question}</p>}

      {goals.map((goal) => (
        <GoalCard key={goal.id} goal={goal} {...props} />
      ))}

      {creatingGoal ? (
        <GoalForm onCancel={() => onCancel(`[data-ng="${term}"]`)} onSave={(text) => onSaveGoal(term, null, text)} />
      ) : (
        <button
          type="button"
          className="pdi-add"
          data-ng={term}
          onClick={() => onEdit({ kind: "goal", term, id: null })}
        >
          + Novo Objetivo
        </button>
      )}
    </section>
  );
}

function GoalCard({
  goal,
  editing,
  onEdit,
  onCancel,
  onSaveGoal,
  onSaveAction,
  onStatus,
  onDelete,
  openActs,
  onToggle,
}: LaneProps & { goal: PdiGoalView }) {
  const { id, term, text, actions, progress, done = 0, total = 0 } = goal;
  const mine = editing?.term === term ? editing : null;

  if (mine?.kind === "goal" && mine.id === id) {
    return (
      <GoalForm
        initial={text}
        onCancel={() => onCancel(`[data-eg="${id}"]`)}
        onSave={(value) => onSaveGoal(term, id, value)}
      />
    );
  }

  const editingActionId = mine?.kind === "action" ? mine.id : undefined;
  const addingHere = mine?.kind === "action" && mine.id === null && mine.goalId === id;

  return (
    <article className="pdi-goal-card" aria-label={`Objetivo: ${text}`}>
      <div className="pdi-goal-head">
        <div className="pdi-goal-main">
          <h2 className="pdi-goal">{text}</h2>
          <p className="meta pdi-goal-count">{total > 0 ? countText(done, total, progress) : "Nenhuma Ação ainda"}</p>
        </div>
        <CardMenu
          label={`Opções do Objetivo ${text}`}
          data={{ "data-eg": id, "data-dg": id }}
          onEdit={() => onEdit({ kind: "goal", term, id })}
          onDelete={() => onDelete({ kind: "goal", goal })}
        />
      </div>
      {total > 0 && <ProgressBar label={`Progresso do Objetivo ${text}`} progress={progress} />}

      <div className="pdi-goal-body">
        {actions.length === 0 && (
          <p className="meta pdi-none">Nenhuma Ação neste Objetivo. O que você vai fazer para chegar lá?</p>
        )}
        {actions.map((action) =>
          editingActionId === action.id ? (
            <ActionForm
              key={action.id}
              action={action}
              goalId={action.goalId}
              onCancel={() => onCancel(`[data-edit="${action.id}"]`)}
              onSave={(goalId, title, dueDate, competencyId) =>
                onSaveAction(action.id, goalId, title, dueDate, competencyId)
              }
            />
          ) : (
            <ActionCard
              key={action.id}
              action={action}
              open={openActs.has(action.id)}
              onToggle={() => onToggle(action.id)}
              onEdit={() => onEdit({ kind: "action", term, id: action.id })}
              onStatus={(status) => onStatus(action, status)}
              onDelete={() => onDelete({ kind: "action", action })}
            />
          ),
        )}
        {addingHere ? (
          <ActionForm
            goalId={id}
            onCancel={() => onCancel(`[data-nag="${id}"]`)}
            onSave={(goalId, title, dueDate, competencyId) => onSaveAction(null, goalId, title, dueDate, competencyId)}
          />
        ) : (
          <button
            type="button"
            className="pdi-add pdi-add-sm"
            data-nag={id}
            aria-label={`+ Ação no Objetivo ${text}`}
            onClick={() => onEdit({ kind: "action", term, id: null, goalId: id })}
          >
            + Ação neste Objetivo
          </button>
        )}
      </div>
    </article>
  );
}

function ProgressBar({ label, progress }: { label: string; progress: number | null }) {
  const percent = percentOf(progress);
  return (
    <div
      className="pdi-bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}

/**
 * Ticket 401: recolhida mostra só o título e a seta; aberta mostra prazo, situação e o menu de 3 pontinhos.
 * Ticket 501: cabeçalho em 3 colunas fixas (título, pontinhos, seta). O menu e o miolo ficam sempre montados;
 * fechados, o CSS os esconde (visibility) depois da animação, o que também os tira do Tab e do leitor de tela.
 */
function ActionCard({
  action,
  open,
  onToggle,
  onEdit,
  onStatus,
  onDelete,
}: {
  action: PdiAction;
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onStatus: (status: PdiStatus) => void;
  onDelete: () => void;
}) {
  const bodyId = `pdi-act-body-${action.id}`;
  const classes = ["pdi-act", action.overdue ? "late" : "", open ? "open" : ""].filter(Boolean).join(" ");
  return (
    <div className={classes}>
      <div className="pdi-act-head">
        <button
          type="button"
          className="pdi-act-toggle"
          aria-expanded={open}
          aria-controls={bodyId}
          data-toggle={action.id}
          onClick={onToggle}
        >
          <span className="pdi-act-title">{action.title}</span>
          {action.overdue && !open && <span className="sr">, Atrasada</span>}
          <span className="pdi-chev">
            <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <path d="M5 7.5 L10 12.5 L15 7.5" />
            </svg>
          </span>
        </button>
        <div className="pdi-act-menu">
          <CardMenu
            label={`Opções da Ação ${action.title}`}
            data={{ "data-edit": action.id, "data-del": action.id }}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </div>
      </div>
      <div id={bodyId} className="pdi-act-body">
        <div className="pdi-act-inner">
          <div className="pdi-act-row">
            <span>{action.dueDate ? `Prazo: ${isoNumericDate(action.dueDate)}` : "Sem prazo"}</span>
            {action.overdue && <span className="pdi-late">Atrasada</span>}
          </div>
          {/* 601b: só no cartão aberto (recolhido, a linha nem existe). */}
          {open && action.competencyId !== null && action.competencyName ? (
            <p className="pdi-act-comp">
              Competência: <a href={`#competencias/${action.competencyId}`}>{action.competencyName}</a>
            </p>
          ) : null}
          <fieldset className="pdi-seg" aria-label={`Situação de ${action.title}`}>
            {STATUSES.map(([status, label]) => (
              <button
                key={status}
                type="button"
                aria-pressed={action.status === status}
                data-status={`${action.id}-${status}`}
                onClick={() => onStatus(status)}
              >
                {label}
              </button>
            ))}
          </fieldset>
        </div>
      </div>
    </div>
  );
}
/** Sem maxlength de propósito (decisão do PM): passar de 500 mostra o aviso ao salvar. */
function GoalForm({
  initial,
  onCancel,
  onSave,
}: {
  initial?: string;
  onCancel: () => void;
  onSave: (text: string) => Promise<string | null>;
}) {
  const [text, setText] = useState(initial ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  const fail = (message: string) => {
    setError(message);
    field.current?.focus();
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return fail(MESSAGES.goal);
    if (visibleLength(value) > GOAL_MAX) return fail(MESSAGES.goalTooLong);
    setSaving(true);
    const problem = await onSave(value);
    setSaving(false);
    if (problem) fail(problem);
  }

  return (
    <form className="pdi-goal-form" onSubmit={submit} noValidate>
      <div className="pdi-label">
        <label htmlFor="pdi-goal-in">Objetivo</label> <span className="meta">obrigatório</span>
      </div>
      <textarea
        ref={field}
        id="pdi-goal-in"
        name="objetivo"
        rows={2}
        value={text}
        placeholder="Ex.: Chegar a Sênior"
        // biome-ignore lint/a11y/noAutofocus: o campo abre por um clique do usuário e o foco vai direto para ele.
        autoFocus
        aria-invalid={error ? true : undefined}
        aria-describedby="pdi-goal-err"
        onChange={(e) => setText(e.target.value)}
      />
      <div className="err" id="pdi-goal-err" role="alert">
        {error}
      </div>
      <div className="pdi-fa">
        <button type="button" className="pdi-btn" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="save pdi-save" disabled={saving}>
          {initial === undefined ? "Adicionar Objetivo" : "Salvar Objetivo"}
        </button>
      </div>
    </form>
  );
}

/** goalId: o Objetivo da Ação; fica fixo (o formulário não move a Ação). */
function ActionForm({
  action,
  goalId,
  onCancel,
  onSave,
}: {
  action?: PdiAction;
  goalId: number;
  onCancel: () => void;
  onSave: (goalId: number, title: string, dueDate: string, competencyId: number | null) => Promise<string | null>;
}) {
  const [title, setTitle] = useState(action?.title ?? "");
  // 601b: Competência opcional; "" é Nenhuma. A lista vem das Competências ativas.
  const [competencyId, setCompetencyId] = useState(action?.competencyId ? String(action.competencyId) : "");
  const [competencies, setCompetencies] = useState<{ id: number; name: string }[] | null>(null);
  const [listFailed, setListFailed] = useState(false);
  useEffect(() => {
    let live = true;
    recordsApi("competencies")
      .list()
      .then((list) => live && setCompetencies(list.map((c) => ({ id: c.id, name: String(c.name ?? "") }))))
      .catch(() => live && setListFailed(true));
    return () => {
      live = false;
    };
  }, []);
  const [dueDate, setDueDate] = useState(action?.dueDate ?? "");
  const [error, setError] = useState<{ field: "title" | "dueDate" | null; text: string }>({
    field: null,
    text: "",
  });
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const dueRef = useRef<HTMLInputElement>(null);

  const fail = (field: "title" | "dueDate" | null, text: string) => {
    setError({ field, text });
    if (field === "title") titleRef.current?.focus();
    if (field === "dueDate") dueRef.current?.focus();
  };

  const fieldOf = (problem: string) =>
    problem === MESSAGES.title ? "title" : problem === MESSAGES.dueDate ? "dueDate" : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return fail("title", MESSAGES.title);
    if (!dueDate) return fail("dueDate", MESSAGES.dueDate);
    setSaving(true);
    const problem = await onSave(goalId, title.trim(), dueDate, competencyId ? Number(competencyId) : null);
    setSaving(false);
    if (problem) fail(fieldOf(problem), problem);
  }

  return (
    <form className="pdi-act pdi-act-form" onSubmit={submit} noValidate>
      <div className="pdi-label">
        <label htmlFor="pdi-act-title">Ação</label> <span className="meta">obrigatório</span>
      </div>
      <input
        ref={titleRef}
        id="pdi-act-title"
        name="acao_titulo"
        value={title}
        placeholder="Ex.: Fazer um curso de oratória"
        autoComplete="off"
        // biome-ignore lint/a11y/noAutofocus: o formulário abre por um clique do usuário e o foco vai direto para ele.
        autoFocus
        required
        aria-invalid={error.field === "title" || undefined}
        aria-describedby="pdi-act-err"
        onChange={(e) => setTitle(e.target.value)}
      />
      <div className="pdi-label">
        <label htmlFor="pdi-act-due">Prazo</label> <span className="meta">obrigatório</span>
      </div>
      <input
        ref={dueRef}
        id="pdi-act-due"
        name="acao_prazo"
        type="date"
        value={dueDate}
        required
        aria-invalid={error.field === "dueDate" || undefined}
        aria-describedby="pdi-act-err"
        onChange={(e) => setDueDate(e.target.value)}
      />
      <div className="pdi-label">
        <label htmlFor="pdi-act-comp">Competência (opcional)</label>
      </div>
      <select
        id="pdi-act-comp"
        name="acao_competencia"
        value={competencyId}
        // Sem a lista, o campo fica travado no valor atual: nada de mostrar "Nenhuma" e gravar outra coisa.
        disabled={competencies === null}
        aria-describedby="pdi-act-comp-note"
        onChange={(e) => setCompetencyId(e.target.value)}
      >
        {competencies === null ? (
          <option value={competencyId}>
            {listFailed ? (action?.competencyName ?? "Nenhuma") : "Carregando Competências…"}
          </option>
        ) : (
          <>
            <option value="">Nenhuma</option>
            {competencies.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </>
        )}
      </select>
      {listFailed || competencies?.length === 0 ? (
        <p className="meta" id="pdi-act-comp-note">
          {listFailed
            ? "Não deu para carregar as Competências. A ligação atual fica como está; tente de novo mais tarde."
            : "Cadastre em Competências para ligar aqui."}
        </p>
      ) : null}
      <div className="err" id="pdi-act-err" role="alert">
        {error.text}
      </div>
      <div className="pdi-fa">
        <button type="button" className="pdi-btn" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="save pdi-save" disabled={saving}>
          {action ? "Salvar Ação" : "Adicionar Ação"}
        </button>
      </div>
    </form>
  );
}
