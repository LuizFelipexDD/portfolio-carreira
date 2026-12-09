import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api, type Dashboard, type Delivery, type TrashItem } from "./api.ts";
import { ConfirmDelete } from "./ConfirmDelete.tsx";
import { Deliveries } from "./Deliveries.tsx";
import { greetingDate } from "./format.ts";
import { Panel } from "./Panel.tsx";
import { PdiView } from "./Pdi.tsx";
import { RecordDrawer } from "./RecordDrawer.tsx";
import { Trash } from "./Trash.tsx";

type View = "painel" | "entregas" | "lixeira" | "pdi";

const VIEWS: Record<string, View> = { "#entregas": "entregas", "#lixeira": "lixeira", "#pdi": "pdi" };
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
  const pendingFocus = useRef<{ list: "deliveries" | "trash"; run: () => void } | null>(null);

  // A Lixeira carrega à parte: se só ela falhar, o Painel e as Entregas seguem normais.
  const loadTrash = useCallback(async () => {
    try {
      setTrashItems(await api.trash());
      setTrashError(null);
    } catch (err) {
      setTrashError(messageOf(err));
    }
  }, []);

  const load = useCallback(async () => {
    const trash = loadTrash();
    try {
      const [dash, list] = await Promise.all([api.dashboard(), api.deliveries()]);
      setDashboard(dash);
      setDeliveries(list);
      setLoadError(null);
    } catch (err) {
      setLoadError(messageOf(err));
    }
    await trash;
  }, [loadTrash]);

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
      (back?.isConnected ? back : recButton.current)?.focus();
    }
    wasOpen.current = drawerOpen;
  }, [drawerOpen]);

  // Foco depois de apagar ou restaurar: espera a lista nova daquela tela (as duas listas chegam em tempos diferentes).
  const runPendingFocus = useCallback((list: "deliveries" | "trash") => {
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

  function showToast(text: string) {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3500);
  }

  /** Depois da lista nova: foca o mesmo lugar da lista (o item seguinte) ou, sem itens, o título da tela. */
  function focusNext(list: "deliveries" | "trash", selector: string, index: number, fallbackId: string) {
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
      showToast(`Entrega “${target.title}” foi para a Lixeira por 30 dias.`);
      await load();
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
      showToast(`Entrega “${item.title}” restaurada.`);
    } catch (err) {
      showToast(messageOf(err));
    } finally {
      setRestoring(null);
      await load();
    }
  }

  const modalOpen = drawerOpen || toDelete !== null;

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDrawer();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [drawerOpen, closeDrawer]);

  function onSaved(delivery: Delivery, seconds: number, edited: boolean) {
    closeDrawer();
    load();
    // Ao editar, o título novo já aparece na lista; o aviso não o repete.
    showToast(edited ? "Entrega atualizada." : `Entrega “${delivery.title}” salva em ${seconds}s`);
  }

  // Aviso das telas que gravam por conta própria (PDI, ticket 102).
  const notify = useCallback((text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3500);
  }, []);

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
            <button
              ref={recButton}
              className="rec"
              type="button"
              aria-haspopup="dialog"
              onClick={() => setDrawerOpen(true)}
            >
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
            <PdiView onToast={notify} onModalChange={setPdiModal} />
          ) : view === "painel" ? (
            <Panel dashboard={dashboard} year={year} error={loadError} />
          ) : view === "lixeira" ? (
            <Trash items={trashItems} error={trashError} busyKey={restoring} onRestore={restore} />
          ) : (
            <Deliveries deliveries={deliveries} error={loadError} onEdit={openEdit} onDelete={askDelete} />
          )}
        </main>
      </div>
      <RecordDrawer open={drawerOpen} onClose={closeDrawer} onSaved={onSaved} editing={editing} />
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
