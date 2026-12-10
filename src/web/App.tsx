import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api, type Dashboard, type Delivery, type RecordItem, recordsApi, type TrashItem } from "./api.ts";
import { ConfirmDelete } from "./ConfirmDelete.tsx";
import { Deliveries } from "./Deliveries.tsx";
import { FEEDBACK_UI } from "./feedbackUi.tsx";
import { greetingDate } from "./format.ts";
import { KindDrawer, KindSwitch, type RegisterKind } from "./KindDrawer.tsx";
import { Panel } from "./Panel.tsx";
import { PdiView } from "./Pdi.tsx";
import { RecordDrawer } from "./RecordDrawer.tsx";
import { RecordList } from "./RecordList.tsx";
import { Trash } from "./Trash.tsx";

type View = "painel" | "entregas" | "lixeira" | "pdi" | "feedbacks";

const VIEWS: Record<string, View> = {
  "#entregas": "entregas",
  "#lixeira": "lixeira",
  "#pdi": "pdi",
  "#feedbacks": "feedbacks",
};
/** Tipos do seletor da gaveta "+ Registrar" (ticket 201). */
const REGISTER_KINDS = [
  { kind: "delivery", label: "Entrega" },
  { kind: FEEDBACK_UI.kind, label: FEEDBACK_UI.singular },
] as const;
const RESTORED: Record<string, string> = {
  delivery: "Entrega restaurada.",
  pdi_action: "Ação restaurada.",
  feedback: "Feedback restaurado.",
};
const feedbacksApi = recordsApi(FEEDBACK_UI.plural);
const readView = (): View => VIEWS[location.hash] ?? "painel";
const messageOf = (err: unknown) => (err instanceof ApiError ? err.message : "Não foi possível carregar os dados.");

export function App() {
  const [view, setView] = useState<View>(readView);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Confirmação de apagar Ação aberta (ticket 102): o topo e o menu também ficam inert.
  const [pdiModal, setPdiModal] = useState(false);
  const [toast, setToast] = useState("");
  const recButton = useRef<HTMLButtonElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  // Ticket 101: editar, apagar e Lixeira.
  const [editing, setEditing] = useState<Delivery | null>(null);
  const [toDelete, setToDelete] = useState<Delivery | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [trashItems, setTrashItems] = useState<TrashItem[] | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [trashError, setTrashError] = useState<string | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<{ list: "deliveries" | "trash" | "feedbacks"; run: () => void } | null>(null);
  // Ticket 201 · Feedbacks: lista, gaveta genérica e confirmação de apagar.
  const [feedbacks, setFeedbacks] = useState<RecordItem[] | null>(null);
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbDrawer, setFbDrawer] = useState<{ editing: RecordItem | null } | null>(null);
  const [fbDelete, setFbDelete] = useState<RecordItem | null>(null);
  const fbReturn = useRef<HTMLElement | null>(null);
  const switching = useRef(false);

  const loadFeedbacks = useCallback(async (): Promise<boolean> => {
    try {
      setFeedbacks(await feedbacksApi.list());
      setFbError(null);
      return true;
    } catch (err) {
      setFbError(messageOf(err));
      return false;
    }
  }, []);

  // A Lixeira carrega à parte: se só ela falhar, o Painel e as Entregas seguem normais.
  const loadTrash = useCallback(async (): Promise<boolean> => {
    try {
      setTrashItems(await api.trash());
      setTrashError(null);
      return true;
    } catch (err) {
      setTrashError(messageOf(err));
      return false;
    }
  }, []);

  /** Devolve o que chegou: sem a lista nova, o foco pendente daquela tela não tem onde cair. */
  const load = useCallback(async (): Promise<{ deliveries: boolean; trash: boolean; feedbacks: boolean }> => {
    const trash = loadTrash();
    const fb = loadFeedbacks();
    let deliveriesOk = false;
    try {
      const [dash, list] = await Promise.all([api.dashboard(), api.deliveries()]);
      setDashboard(dash);
      setDeliveries(list);
      setLoadError(null);
      deliveriesOk = true;
    } catch (err) {
      setLoadError(messageOf(err));
    }
    return { deliveries: deliveriesOk, trash: await trash, feedbacks: await fb };
  }, [loadTrash, loadFeedbacks]);

  useEffect(() => {
    load();
    const onHash = () => setView(readView());
    // A IA pode mudar os dados por fora: ao voltar o foco à janela, busca de novo (ADR 0004).
    const onFocus = () => load();
    addEventListener("hashchange", onHash);
    addEventListener("focus", onFocus);
    return () => {
      removeEventListener("hashchange", onHash);
      removeEventListener("focus", onFocus);
    };
  }, [load]);

  // Outras telas também mandam itens para a Lixeira (a Ação do PDI): ao abrir a Lixeira, busca de novo.
  useEffect(() => {
    if (view === "lixeira") loadTrash();
  }, [view, loadTrash]);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setEditing(null);
  }, []);

  // Ao fechar, o foco volta para quem abriu ("+ Registrar" ou o "Editar" da Entrega) depois que a página deixa de ser inert.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !drawerOpen) {
      const back = returnFocus.current;
      returnFocus.current = null;
      // Trocar para Feedback no seletor fecha esta gaveta, mas o foco fica na gaveta nova.
      if (!switching.current) (back?.isConnected ? back : recButton.current)?.focus();
    }
    if (!drawerOpen) switching.current = false;
    wasOpen.current = drawerOpen;
  }, [drawerOpen]);

  // Gaveta do Feedback: ao fechar, o foco volta a quem abriu (ou a "+ Registrar").
  const fbOpen = fbDrawer !== null;
  const wasFbOpen = useRef(false);
  useEffect(() => {
    if (wasFbOpen.current && !fbOpen && !switching.current) {
      const back = fbReturn.current;
      fbReturn.current = null;
      (back?.isConnected ? back : recButton.current)?.focus();
    }
    if (!fbOpen) switching.current = false;
    wasFbOpen.current = fbOpen;
  }, [fbOpen]);
  const wasFbDelete = useRef(false);
  useEffect(() => {
    const open = fbDelete !== null;
    if (wasFbDelete.current && !open) {
      const back = fbReturn.current;
      fbReturn.current = null;
      if (back?.isConnected) back.focus();
    }
    wasFbDelete.current = open;
  }, [fbDelete]);

  // Foco depois de apagar ou restaurar: espera a lista nova daquela tela (as duas listas chegam em tempos diferentes).
  const runPendingFocus = useCallback((list: "deliveries" | "trash" | "feedbacks") => {
    const pending = pendingFocus.current;
    if (pending?.list !== list) return;
    pendingFocus.current = null;
    pending.run();
  }, []);
  useEffect(() => {
    if (deliveries !== null) runPendingFocus("deliveries");
  }, [deliveries, runPendingFocus]);
  useEffect(() => {
    if (trashItems !== null) runPendingFocus("trash");
  }, [trashItems, runPendingFocus]);
  useEffect(() => {
    if (feedbacks !== null) runPendingFocus("feedbacks");
  }, [feedbacks, runPendingFocus]);

  // Também é o aviso das telas que gravam por conta própria (PDI, ticket 102).
  const showToast = useCallback((text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3500);
  }, []);

  /**
   * Se a lista nova não chegou, o foco pendente não espera a próxima carga (que viria quando o usuário já está
   * em outro lugar): vai já para o título da tela.
   */
  function settlePendingFocus(list: "deliveries" | "trash" | "feedbacks", loaded: boolean, fallbackId: string) {
    if (loaded || pendingFocus.current?.list !== list) return;
    pendingFocus.current = null;
    document.getElementById(fallbackId)?.focus();
  }

  /** Depois da lista nova: foca o mesmo lugar da lista (o item seguinte) ou, sem itens, o título da tela. */
  function focusNext(list: "deliveries" | "trash" | "feedbacks", selector: string, index: number, fallbackId: string) {
    pendingFocus.current = {
      list,
      run: () => {
        const all = document.querySelectorAll<HTMLElement>(selector);
        (all[index] ?? all[all.length - 1] ?? document.getElementById(fallbackId))?.focus();
      },
    };
  }

  function openEdit(delivery: Delivery) {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setEditing(delivery);
    setDrawerOpen(true);
  }

  // Ao cancelar (Esc, Cancelar ou clique fora), o foco volta ao "Apagar" depois que a página deixa de ser inert.
  const wasDeleteOpen = useRef(false);
  useEffect(() => {
    const open = toDelete !== null;
    if (wasDeleteOpen.current && !open) {
      const back = returnFocus.current;
      returnFocus.current = null;
      if (back?.isConnected) back.focus();
    }
    wasDeleteOpen.current = open;
  }, [toDelete]);

  const cancelDelete = useCallback(() => setToDelete(null), []);

  function askDelete(delivery: Delivery) {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setToDelete(delivery);
  }

  async function confirmDelete() {
    const target = toDelete;
    if (!target || deleting) return;
    const opener = returnFocus.current;
    const index = opener ? [...document.querySelectorAll("[data-del]")].indexOf(opener) : -1;
    setDeleting(true);
    try {
      await api.deleteDelivery(target.id);
      setToDelete(null);
      returnFocus.current = null;
      focusNext("deliveries", "[data-del]", Math.max(index, 0), "h-entregas");
      showToast("Entrega apagada.");
      settlePendingFocus("deliveries", (await load()).deliveries, "h-entregas");
    } catch (err) {
      setToDelete(null);
      showToast(messageOf(err));
      await load();
    } finally {
      setDeleting(false);
    }
  }

  async function restore(item: TrashItem) {
    const key = `${item.kind}:${item.id}`;
    if (restoring) return;
    const index = [...document.querySelectorAll("[data-rest]")].findIndex((el) => el.getAttribute("data-rest") === key);
    setRestoring(key);
    try {
      await api.restore(item);
      focusNext("trash", "[data-rest]", Math.max(index, 0), "h-lixeira");
      showToast(RESTORED[item.kind] ?? "Item restaurado.");
    } catch (err) {
      showToast(messageOf(err));
    } finally {
      setRestoring(null);
      settlePendingFocus("trash", (await load()).trash, "h-lixeira");
    }
  }

  const modalOpen = drawerOpen || toDelete !== null || fbOpen || fbDelete !== null;

  useEffect(() => {
    if (!drawerOpen && !fbOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      closeDrawer();
      setFbDrawer(null);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [drawerOpen, fbOpen, closeDrawer]);

  /** "+ Registrar": na tela Feedbacks já abre no Feedback; nas outras, na Entrega. */
  function openRegister() {
    if (view === "feedbacks") setFbDrawer({ editing: null });
    else setDrawerOpen(true);
  }
  function pickKind(kind: RegisterKind) {
    switching.current = true;
    if (kind === "delivery") {
      setFbDrawer(null);
      setDrawerOpen(true);
    } else {
      closeDrawer();
      setFbDrawer({ editing: null });
    }
  }
  const switcher = (current: RegisterKind) => <KindSwitch current={current} kinds={REGISTER_KINDS} onPick={pickKind} />;

  function onFeedbackSaved(_item: RecordItem, seconds: number, edited: boolean) {
    setFbDrawer(null);
    load();
    showToast(edited ? "Feedback atualizado." : `Feedback salvo em ${seconds}s`);
  }
  function editFeedback(item: RecordItem) {
    fbReturn.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setFbDrawer({ editing: item });
  }
  function askDeleteFeedback(item: RecordItem) {
    fbReturn.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setFbDelete(item);
  }
  const cancelFbDelete = useCallback(() => setFbDelete(null), []);
  async function confirmFbDelete() {
    const target = fbDelete;
    if (!target || deleting) return;
    const opener = fbReturn.current;
    const index = opener ? [...document.querySelectorAll("[data-rdel]")].indexOf(opener) : -1;
    setDeleting(true);
    try {
      await feedbacksApi.remove(target.id);
      fbReturn.current = null;
      setFbDelete(null);
      focusNext("feedbacks", "[data-rdel]", Math.max(index, 0), "h-feedbacks");
      showToast("Feedback apagado.");
      settlePendingFocus("feedbacks", (await load()).feedbacks, "h-feedbacks");
    } catch (err) {
      setFbDelete(null);
      showToast(messageOf(err));
      await load();
    } finally {
      setDeleting(false);
    }
  }

  function onSaved(delivery: Delivery, seconds: number, edited: boolean) {
    closeDrawer();
    load();
    // Ao editar, o título novo já aparece na lista; o aviso não o repete.
    showToast(edited ? "Entrega atualizada." : `Entrega “${delivery.title}” salva em ${seconds}s`);
  }

  const year = dashboard?.year ?? new Date().getFullYear();

  return (
    <>
      {/* Botão, não link: o hash é a navegação, então pular só leva o foco ao <main>. */}
      <button
        className="skip"
        type="button"
        inert={modalOpen || pdiModal}
        onClick={() => document.getElementById("conteudo")?.focus()}
      >
        Pular para o conteúdo
      </button>
      <div className="wrap" inert={modalOpen}>
        <header inert={pdiModal}>
          <div className="top">
            <div>
              <p className="title">Portfólio de Carreira</p>
              <p className="greet">{greetingDate()} · aconteceu algo hoje? Registre agora.</p>
            </div>
            <button ref={recButton} className="rec" type="button" aria-haspopup="dialog" onClick={openRegister}>
              + Registrar
            </button>
          </div>
          <nav aria-label="Seções">
            <div className="g">
              <a href="#painel" aria-current={view === "painel" ? "page" : undefined}>
                Painel
              </a>
              <a href="#pdi" aria-current={view === "pdi" ? "page" : undefined}>
                PDI
              </a>
            </div>
            <div className="g">
              <span className="gl">Registros</span>
              <a href="#entregas" aria-current={view === "entregas" ? "page" : undefined}>
                Entregas
              </a>
              <a href="#feedbacks" aria-current={view === "feedbacks" ? "page" : undefined}>
                Feedbacks
              </a>
            </div>
            <div className="g">
              <a href="#lixeira" aria-current={view === "lixeira" ? "page" : undefined}>
                Lixeira
              </a>
            </div>
          </nav>
        </header>
        <main id="conteudo" tabIndex={-1}>
          {view === "pdi" ? (
            <PdiView onToast={showToast} onModalChange={setPdiModal} />
          ) : view === "painel" ? (
            <Panel dashboard={dashboard} year={year} error={loadError} onToast={showToast} onChanged={load} />
          ) : view === "feedbacks" ? (
            <RecordList
              ui={FEEDBACK_UI}
              items={feedbacks}
              error={fbError}
              onRetry={loadFeedbacks}
              onEdit={editFeedback}
              onDelete={askDeleteFeedback}
            />
          ) : view === "lixeira" ? (
            <Trash items={trashItems} error={trashError} busyKey={restoring} onRestore={restore} />
          ) : (
            <Deliveries deliveries={deliveries} error={loadError} onEdit={openEdit} onDelete={askDelete} />
          )}
        </main>
      </div>
      <RecordDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        onSaved={onSaved}
        editing={editing}
        switcher={switcher("delivery")}
      />
      {fbDrawer ? (
        <KindDrawer
          ui={FEEDBACK_UI}
          editing={fbDrawer.editing}
          switcher={switcher(FEEDBACK_UI.kind)}
          onClose={() => setFbDrawer(null)}
          onSaved={onFeedbackSaved}
        />
      ) : null}
      <ConfirmDelete
        target={fbDelete ? { what: "o Feedback", title: FEEDBACK_UI.titleOf(fbDelete) } : null}
        busy={deleting}
        onCancel={cancelFbDelete}
        onConfirm={confirmFbDelete}
      />
      <ConfirmDelete
        target={toDelete ? { what: "a Entrega", title: toDelete.title } : null}
        busy={deleting}
        onCancel={cancelDelete}
        onConfirm={confirmDelete}
      />
      <div className={toast ? "toast on" : "toast"} role="status">
        {toast}
      </div>
    </>
  );
}
