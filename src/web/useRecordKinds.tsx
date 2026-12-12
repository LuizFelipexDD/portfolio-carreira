// Ticket 201 (R3): estado e cuidados de tela de TODOS os tipos simples (Feedback, Curso, Resultado), feitos uma vez.
// Um tipo novo entra com o seu arquivo de interface (ex.: feedbackUi.tsx) e uma linha em RECORD_KINDS (App.tsx).
import { type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { ApiError, type RecordItem, recordsApi } from "./api.ts";
import { ConfirmDelete } from "./ConfirmDelete.tsx";
import { KindDrawer } from "./KindDrawer.tsx";
import { RecordList } from "./RecordList.tsx";
import type { RecordKindUi } from "./records.ts";

type Options = {
  kinds: readonly RecordKindUi[];
  /** "Novo registro": destino do foco quando quem abriu a gaveta não existe mais. */
  recButton: RefObject<HTMLButtonElement | null>;
  /** true enquanto o seletor "Entrega | Feedback" troca de gaveta: o foco fica na gaveta nova. */
  switching: RefObject<boolean>;
  switcher: (kind: string) => ReactNode;
  showToast: (text: string) => void;
  /** Depois de gravar ou apagar: o App busca o resto (Painel, Lixeira). */
  onChanged: () => unknown;
};

const messageOf = (err: unknown) => (err instanceof ApiError ? err.message : "Não foi possível carregar os dados.");
/** "o" → "apagado", "a" → "apagada". */
const ending = (ui: RecordKindUi) => (ui.article === "o" ? "o" : "a");
export const restoredText = (ui: RecordKindUi) => `${ui.singular} restaurad${ending(ui)}.`;
const headingOf = (ui: RecordKindUi) => `h-${ui.hash}`;

export function useRecordKinds({ kinds, recButton, switching, switcher, showToast, onChanged }: Options) {
  const [items, setItems] = useState<Record<string, RecordItem[] | null>>({});
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [drawer, setDrawer] = useState<{ kind: string; editing: RecordItem | null } | null>(null);
  /** after: em vez do foco na lista, quem pediu decide (ex.: o detalhe da Competência volta à lista, 601a). */
  const [toDelete, setToDelete] = useState<{ kind: string; item: RecordItem; after?: () => void } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<{ kind: string; run: () => void } | null>(null);
  const changed = useRef(onChanged);
  changed.current = onChanged;
  const uiOf = useCallback((kind: string) => kinds.find((k) => k.kind === kind) as RecordKindUi, [kinds]);

  const loadKind = useCallback(async (ui: RecordKindUi): Promise<boolean> => {
    try {
      const list = await recordsApi(ui.plural).list();
      setItems((all) => ({ ...all, [ui.kind]: list }));
      setErrors((all) => ({ ...all, [ui.kind]: null }));
      return true;
    } catch (err) {
      setErrors((all) => ({ ...all, [ui.kind]: messageOf(err) }));
      // Sem a lista nova (depois de apagar ou de editar), o foco pendente não espera a próxima carga.
      if (pendingFocus.current?.kind === ui.kind) pendingFocus.current = null;
      return false;
    }
  }, []);
  const loadAll = useCallback(async () => (await Promise.all(kinds.map(loadKind))).every(Boolean), [kinds, loadKind]);

  // Foco depois de apagar: espera a lista nova daquele tipo.
  useEffect(() => {
    const pending = pendingFocus.current;
    if (pending && items[pending.kind]) {
      pendingFocus.current = null;
      pending.run();
    }
  }, [items]);

  // Gaveta: ao fechar, o foco volta a quem abriu (ou a "Novo registro"), salvo na troca pelo seletor.
  const drawerOpen = drawer !== null;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !drawerOpen && !switching.current) {
      const back = returnFocus.current;
      returnFocus.current = null;
      (back?.isConnected ? back : recButton.current)?.focus();
    }
    if (!drawerOpen) switching.current = false;
    wasOpen.current = drawerOpen;
  }, [drawerOpen, recButton, switching]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawer(null);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  // Confirmação: ao cancelar, o foco volta ao "Apagar" de origem.
  const deleteOpen = toDelete !== null;
  const wasDeleteOpen = useRef(false);
  useEffect(() => {
    if (wasDeleteOpen.current && !deleteOpen) {
      const back = returnFocus.current;
      returnFocus.current = null;
      if (back?.isConnected) back.focus();
    }
    wasDeleteOpen.current = deleteOpen;
  }, [deleteOpen]);

  const rememberOpener = () => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  };
  const cancelDelete = useCallback(() => setToDelete(null), []);

  async function confirmDelete() {
    const target = toDelete;
    if (!target || deleting) return;
    const ui = uiOf(target.kind);
    const opener = returnFocus.current;
    const index = opener ? [...document.querySelectorAll("[data-rdel]")].indexOf(opener) : -1;
    setDeleting(true);
    try {
      await recordsApi(ui.plural).remove(target.item.id);
      returnFocus.current = null;
      setToDelete(null);
      // Depois da lista nova: o "Apagar" seguinte ou, sem itens, o título da tela.
      pendingFocus.current = {
        kind: ui.kind,
        run: target.after
          ? () => document.getElementById(headingOf(ui))?.focus()
          : () => {
              const all = document.querySelectorAll<HTMLElement>("[data-rdel]");
              (all[Math.max(index, 0)] ?? all[all.length - 1] ?? document.getElementById(headingOf(ui)))?.focus();
            },
      };
      target.after?.();
      showToast(`${ui.singular} apagad${ending(ui)}.`);
      const loaded = await loadKind(ui);
      // Sem a lista nova, o foco não espera a próxima carga: vai já para o título.
      if (!loaded) document.getElementById(headingOf(ui))?.focus();
      changed.current();
    } catch (err) {
      setToDelete(null);
      showToast(messageOf(err));
      await loadKind(ui);
    } finally {
      setDeleting(false);
    }
  }

  function onSaved(ui: RecordKindUi, item: RecordItem, seconds: number, edited: boolean) {
    // Ao editar, o item pode mudar de grupo (Curso Em andamento → Concluído): depois da lista nova, o foco
    // vai ao "Editar" dele, que pode ser outro botão (ticket 202).
    if (edited) {
      pendingFocus.current = {
        kind: ui.kind,
        run: () => document.querySelector<HTMLElement>(`[data-redit="${item.id}"]`)?.focus(),
      };
    }
    setDrawer(null);
    changed.current(); // o load do App busca também as listas dos tipos (loadAll)
    showToast(edited ? `${ui.singular} atualizad${ending(ui)}.` : `${ui.singular} salv${ending(ui)} em ${seconds}s`);
  }

  const drawerUi = drawer ? uiOf(drawer.kind) : null;
  const deleteUi = toDelete ? uiOf(toDelete.kind) : null;

  return {
    loadAll,
    modalOpen: drawerOpen || deleteOpen,
    openNew: (kind: string) => setDrawer({ kind, editing: null }),
    close: () => setDrawer(null),
    /** 601a: lista já carregada de um tipo (o detalhe busca de novo quando ela muda). */
    itemsOf: (kind: string) => items[kind] ?? null,
    edit: (kind: string, item: RecordItem) => {
      rememberOpener();
      setDrawer({ kind, editing: item });
    },
    askDelete: (kind: string, item: RecordItem, after?: () => void) => {
      rememberOpener();
      setToDelete({ kind, item, after });
    },
    renderList: (ui: RecordKindUi) => (
      <RecordList
        ui={ui}
        items={items[ui.kind] ?? null}
        error={errors[ui.kind] ?? null}
        onRetry={() => loadKind(ui)}
        onEdit={(item) => {
          rememberOpener();
          setDrawer({ kind: ui.kind, editing: item });
        }}
        onDelete={(item) => {
          rememberOpener();
          setToDelete({ kind: ui.kind, item });
        }}
      />
    ),
    modals: (
      <>
        {drawer && drawerUi ? (
          <KindDrawer
            key={drawer.kind}
            ui={drawerUi}
            editing={drawer.editing}
            switcher={switcher(drawer.kind)}
            onClose={() => setDrawer(null)}
            onSaved={(item, seconds, edited) => onSaved(drawerUi, item, seconds, edited)}
          />
        ) : null}
        <ConfirmDelete
          target={
            toDelete && deleteUi
              ? { what: `${deleteUi.article} ${deleteUi.singular}`, title: deleteUi.titleOf(toDelete.item) }
              : null
          }
          busy={deleting}
          onCancel={cancelDelete}
          onConfirm={confirmDelete}
        />
      </>
    ),
  };
}
