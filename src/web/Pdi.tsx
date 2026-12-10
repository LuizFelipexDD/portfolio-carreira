// Tela PDI (ticket 102): 3 blocos com objetivo e Ações. Progresso, atrasada e ordem vêm prontos do core.
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ApiError, type Pdi, type PdiAction, type PdiBlock, type PdiStatus, type PdiTerm, pdiApi } from "./api.ts";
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

const MESSAGES = { title: "Escreva um título para a Ação.", dueDate: "Escolha o prazo." } as const;
const LOAD_ERROR = "Não foi possível carregar o PDI.";

const messageOf = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);
const fieldsOf = (err: unknown): Record<string, string | undefined> =>
  err instanceof ApiError ? (err.fields as Record<string, string | undefined>) : {};

type Editing = { kind: "goal"; term: PdiTerm } | { kind: "action"; term: PdiTerm; id: number | null } | null;

/** onModalChange: avisa o App quando a confirmação abre ou fecha, para o topo e o menu também ficarem inert.
 *  onChanged: o load() do App, chamado depois de toda gravação que deu certo, para o Painel não depender de F5 (ticket 301). */
type Props = { onToast: (text: string) => void; onModalChange?: (open: boolean) => void; onChanged?: () => unknown };

export function PdiView({ onToast, onModalChange, onChanged }: Props) {
  const [pdi, setPdi] = useState<Pdi | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [toDelete, setToDeleteState] = useState<PdiAction | null>(null);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLElement>(null);
  /** Para onde o foco vai depois da próxima renderização (seletor dentro da tela). */
  const focusNext = useRef<string | null>(null);

  // Mesma renderização para a tela e o App: o foco só volta quando nada mais está inert.
  const setToDelete = useCallback(
    (action: PdiAction | null) => {
      setToDeleteState(action);
      onModalChange?.(action !== null);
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

  async function saveGoal(term: PdiTerm, goal: string): Promise<string | null> {
    try {
      await pdiApi.setGoal(term, goal);
    } catch (err) {
      return messageOf(err, "Não foi possível salvar o objetivo.");
    }
    await reload();
    stopEditing(`[data-goal="${term}"]`);
    onToast(`Objetivo do ${TERMS[term].word} prazo salvo.`);
    return null;
  }

  async function saveAction(term: PdiTerm, id: number | null, title: string, dueDate: string) {
    let saved: PdiAction;
    try {
      saved =
        id === null
          ? await pdiApi.createAction({ term, title, dueDate })
          : await pdiApi.updateAction(id, { title, dueDate });
    } catch (err) {
      const fields = fieldsOf(err);
      return fields.title ?? fields.dueDate ?? messageOf(err, "Não foi possível salvar a Ação.");
    }
    await reload();
    stopEditing(`[data-edit="${saved.id}"]`);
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
    if (toDelete) focusNext.current = `[data-del="${toDelete.id}"]`;
    setToDelete(null);
  }, [toDelete, setToDelete]);

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      await pdiApi.removeAction(toDelete.id);
    } catch (err) {
      onToast(messageOf(err, "Não foi possível apagar a Ação."));
      setBusy(false);
      return;
    }
    if (editing?.kind === "action" && editing.id === toDelete.id) setEditing(null);
    focusNext.current = `[data-new="${toDelete.term}"]`;
    setToDelete(null);
    setBusy(false);
    await reload();
    onToast("Ação apagada.");
  }

  const empty = !!pdi?.blocks.every((b) => b.goal === null && b.actions.length === 0);

  return (
    <section ref={root} className="view on" aria-labelledby="h-pdi">
      <div inert={toDelete !== null}>
        <h1 id="h-pdi" className="title page-title" tabIndex={-1}>
          Seu PDI
        </h1>
        <p className="meta">
          {empty
            ? "Comece escrevendo onde você quer chegar em cada prazo. Depois, as Ações para chegar lá."
            : "Do curto ao longo prazo, do mais próximo ao mais distante."}
        </p>
        {loadError ? (
          <p className="err-box">{loadError}</p>
        ) : pdi === null ? (
          <p className="meta">Carregando o PDI…</p>
        ) : (
          <div className="pdi-lanes">
            {pdi.blocks.map((block) => (
              <Block
                key={block.term}
                block={block}
                editing={editing}
                onEdit={setEditing}
                onCancel={stopEditing}
                onSaveGoal={saveGoal}
                onSaveAction={saveAction}
                onStatus={setStatus}
                onDelete={setToDelete}
              />
            ))}
          </div>
        )}
      </div>
      <ConfirmDelete
        target={toDelete && { what: "a Ação do PDI", title: toDelete.title }}
        busy={busy}
        onCancel={cancelDelete}
        onConfirm={confirmDelete}
      />
    </section>
  );
}

type BlockProps = {
  block: PdiBlock;
  editing: Editing;
  onEdit: (editing: Editing) => void;
  onCancel: (focus: string) => void;
  onSaveGoal: (term: PdiTerm, goal: string) => Promise<string | null>;
  onSaveAction: (term: PdiTerm, id: number | null, title: string, dueDate: string) => Promise<string | null>;
  onStatus: (action: PdiAction, status: PdiStatus) => void;
  onDelete: (action: PdiAction) => void;
};

function Block({ block, editing, onEdit, onCancel, onSaveGoal, onSaveAction, onStatus, onDelete }: BlockProps) {
  const { term, goal, progress, done = 0, total = 0, actions } = block;
  const info = TERMS[term];
  const labelId = `pdi-lane-${term}`;
  const editingGoal = editing?.kind === "goal" && editing.term === term;
  const editingId = editing?.kind === "action" && editing.term === term ? editing.id : undefined;

  const percent = progress === null ? 0 : Math.round(progress * 100);

  return (
    <section className="pdi-lane" aria-labelledby={labelId}>
      <div className="pdi-when" id={labelId}>
        {info.name} · {info.range}
      </div>

      {editingGoal ? (
        <GoalForm
          term={term}
          initial={goal ?? ""}
          onCancel={() => onCancel(`[data-goal="${term}"]`)}
          onSave={(text) => onSaveGoal(term, text)}
        />
      ) : goal ? (
        <div className="pdi-obj">
          <h2 className="pdi-goal">{goal}</h2>
          <button
            type="button"
            className="pdi-btn"
            data-goal={term}
            aria-label={`Editar objetivo do ${info.word} prazo`}
            onClick={() => onEdit({ kind: "goal", term })}
          >
            Editar
          </button>
        </div>
      ) : (
        <>
          <p className="meta pdi-question">{info.question}</p>
          <button type="button" className="pdi-add" data-goal={term} onClick={() => onEdit({ kind: "goal", term })}>
            + Escrever o objetivo
          </button>
        </>
      )}

      {actions.length > 0 ? (
        <>
          <p className="meta pdi-count">
            {done} de {total} {total === 1 ? "ação feita" : "ações feitas"} ({percent}%)
          </p>
          <div
            className="pdi-bar"
            role="progressbar"
            aria-label={`Progresso do ${info.word} prazo`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <i style={{ width: `${percent}%` }} />
          </div>
        </>
      ) : (
        <p className="meta pdi-none">Nenhuma Ação ainda. O que você vai fazer para chegar lá?</p>
      )}

      {actions.map((action) =>
        editingId === action.id ? (
          <ActionForm
            key={action.id}
            action={action}
            onCancel={() => onCancel(`[data-edit="${action.id}"]`)}
            onSave={(title, dueDate) => onSaveAction(term, action.id, title, dueDate)}
          />
        ) : (
          <ActionCard
            key={action.id}
            action={action}
            onEdit={() => onEdit({ kind: "action", term, id: action.id })}
            onStatus={(status) => onStatus(action, status)}
            onDelete={() => onDelete(action)}
          />
        ),
      )}

      {editingId === null ? (
        <ActionForm
          onCancel={() => onCancel(`[data-new="${term}"]`)}
          onSave={(title, dueDate) => onSaveAction(term, null, title, dueDate)}
        />
      ) : (
        <button
          type="button"
          className="pdi-add"
          data-new={term}
          onClick={() => onEdit({ kind: "action", term, id: null })}
        >
          + Nova Ação do PDI
        </button>
      )}
    </section>
  );
}

function ActionCard({
  action,
  onEdit,
  onStatus,
  onDelete,
}: {
  action: PdiAction;
  onEdit: () => void;
  onStatus: (status: PdiStatus) => void;
  onDelete: () => void;
}) {
  return (
    <div className={action.overdue ? "pdi-act late" : "pdi-act"}>
      <div className="pdi-act-title">{action.title}</div>
      <div className="pdi-act-row">
        <span>{action.dueDate ? `Prazo: ${isoNumericDate(action.dueDate)}` : "Sem prazo"}</span>
        {action.overdue && <span className="pdi-late">Atrasada</span>}
      </div>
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
      <div className="pdi-act-buttons">
        <button
          type="button"
          className="pdi-btn"
          data-edit={action.id}
          aria-label={`Editar Ação ${action.title}`}
          onClick={onEdit}
        >
          Editar
        </button>
        <button
          type="button"
          className="pdi-btn del"
          data-del={action.id}
          aria-label={`Apagar Ação ${action.title}`}
          onClick={onDelete}
        >
          Apagar
        </button>
      </div>
    </div>
  );
}

function GoalForm({
  term,
  initial,
  onCancel,
  onSave,
}: {
  term: PdiTerm;
  initial: string;
  onCancel: () => void;
  onSave: (goal: string) => Promise<string | null>;
}) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const problem = await onSave(text);
    setSaving(false);
    if (problem) setError(problem);
  }

  return (
    <form className="pdi-goal-form" onSubmit={submit} noValidate>
      <label className="sr" htmlFor="pdi-goal-in">
        Objetivo do {TERMS[term].word} prazo
      </label>
      <textarea
        id="pdi-goal-in"
        name="objetivo"
        value={text}
        placeholder="Ex.: Chegar a Sênior"
        // biome-ignore lint/a11y/noAutofocus: o campo abre por um clique do usuário e o foco vai direto para ele.
        autoFocus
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
          Salvar objetivo
        </button>
      </div>
    </form>
  );
}

function ActionForm({
  action,
  onCancel,
  onSave,
}: {
  action?: PdiAction;
  onCancel: () => void;
  onSave: (title: string, dueDate: string) => Promise<string | null>;
}) {
  const [title, setTitle] = useState(action?.title ?? "");
  const [dueDate, setDueDate] = useState(action?.dueDate ?? "");
  const [error, setError] = useState<{ field: "title" | "dueDate" | null; text: string }>({ field: null, text: "" });
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const dueRef = useRef<HTMLInputElement>(null);

  const fail = (field: "title" | "dueDate" | null, text: string) => {
    setError({ field, text });
    if (field === "title") titleRef.current?.focus();
    if (field === "dueDate") dueRef.current?.focus();
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return fail("title", MESSAGES.title);
    if (!dueDate) return fail("dueDate", MESSAGES.dueDate);
    setSaving(true);
    const problem = await onSave(title.trim(), dueDate);
    setSaving(false);
    if (problem) fail(problem === MESSAGES.title ? "title" : problem === MESSAGES.dueDate ? "dueDate" : null, problem);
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
