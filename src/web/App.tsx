import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api, type Dashboard, type Delivery, type RestoredOutcome, type TrashItem } from "./api.ts";
import { CompetencyDetail } from "./CompetencyDetail.tsx";
import { ConfirmDelete } from "./ConfirmDelete.tsx";
import { Deliveries } from "./Deliveries.tsx";
import { greetingDate } from "./format.ts";
import { KindSwitch, type RegisterKind } from "./KindDrawer.tsx";
import { Panel } from "./Panel.tsx";
import { PdiView } from "./Pdi.tsx";
import { PrepareView } from "./Prepare.tsx";
import { RecordDrawer } from "./RecordDrawer.tsx";
import { RECORD_KINDS } from "./recordKinds.ts";
import { ThemeMenu } from "./ThemeMenu.js";
import { Trash } from "./Trash.tsx";
import { restoredText, useRecordKinds } from "./useRecordKinds.tsx";

const VIEWS: Record<string, string> = {
  "#entregas": "entregas",
  /** 702: o endereço antigo dos Resultados leva às Entregas, onde o Resultado mora agora. */
  "#resultados": "entregas",
  "#lixeira": "lixeira",
  "#pdi": "pdi",
  /** 801: consulta, não tipo de registro. */
  "#preparar": "preparar",
  ...Object.fromEntries(RECORD_KINDS.map((k) => [`#${k.hash}`, k.hash])),
};
/** 601a: o menu separa Registros de Crescimento. */
const REGISTROS = RECORD_KINDS.filter((k) => (k.menuGroup ?? "registros") === "registros");
const CRESCIMENTO = RECORD_KINDS.filter((k) => k.menuGroup === "crescimento");
/** Tipos do seletor da gaveta "Novo registro" (ticket 201). */
const REGISTER_KINDS = [
  { kind: "delivery", label: "Entrega" },
  ...RECORD_KINDS.map((k) => ({ kind: k.kind, label: k.singular })),
];

/** 702: "Resultado restaurado na Entrega "X"." e o aviso quando a Entrega está na Lixeira. */
function restoredOutcomeToast({ deliveries }: RestoredOutcome): string {
  const names = deliveries.map((d) => `"${d.title}"${d.inTrash ? " (ela está na Lixeira)" : ""}`).join(", ");
  return `Resultado restaurado na${deliveries.length === 1 ? "" : "s"} Entrega${deliveries.length === 1 ? "" : "s"} ${names}.`;
}

const RESTORED: Record<string, string> = {
  delivery: "Entrega restaurada.",
  outcome: "Resultado restaurado.",
  pdi_action: "Ação restaurada.",
  ...Object.fromEntries(RECORD_KINDS.map((k) => [k.kind, restoredText(k)])),
};
/** 601a: #competencias/ID abre o detalhe da Competência. */
const DETAIL = /^#competencias\/(\d{1,15})$/;
const readView = (): string => (DETAIL.test(location.hash) ? "competencia" : (VIEWS[location.hash] ?? "painel"));
const detailId = (): number => Number(DETAIL.exec(location.hash)?.[1] ?? 0);
const messageOf = (err: unknown) => (err instanceof ApiError ? err.message : "Não foi possível carregar os dados.");

export function App() {
  const [view, setView] = useState<string>(readView);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  /** Ticket 403: ano do Painel (contador de Entregas e meses). Padrão: o ano atual; o load sempre busca este. */
  const yearRef = useRef(new Date().getFullYear());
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
  const deleteTarget = useRef<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [trashItems, setTrashItems] = useState<TrashItem[] | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [trashError, setTrashError] = useState<string | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<{ list: "deliveries" | "trash"; run: () => void } | null>(null);
  // Troca de gaveta pelo seletor "Entrega | Feedback": o foco fica na gaveta nova.
  const switching = useRef(false);

  // Também é o aviso das telas que gravam por conta própria (PDI, ticket 102).
  const showToast = useCallback((text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3500);
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setEditing(null);
  }, []);

  const loadRef = useRef<() => unknown>(() => undefined);
  const kinds = useRecordKinds({
    kinds: RECORD_KINDS,
    recButton,
    switching,
    switcher: (kind) => switcher(kind),
    showToast,
    onChanged: () => loadRef.current(),
  });
  const { loadAll } = kinds;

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
  const load = useCallback(async (): Promise<{ deliveries: boolean; trash: boolean }> => {
    const trash = loadTrash();
    const records = loadAll();
    let deliveriesOk = false;
    try {
      const [dash, list] = await Promise.all([
        // Ano atual vai sem ?year= (o servidor usa o ano de hoje; contrato dos testes 301).
        api.dashboard(yearRef.current === new Date().getFullYear() ? undefined : yearRef.current),
        api.deliveries(),
      ]);
      setDashboard(dash);
      setDeliveries(list);
      setLoadError(null);
      deliveriesOk = true;
    } catch (err) {
      setLoadError(messageOf(err));
    }
    await records;
    return { deliveries: deliveriesOk, trash: await trash };
  }, [loadTrash, loadAll]);
  loadRef.current = load;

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

  // Ao fechar, o foco volta para quem abriu ("Novo registro" ou o "Editar" da Entrega) depois que a página deixa de ser inert.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !drawerOpen) {
      const back = returnFocus.current;
      returnFocus.current = null;
      if (!switching.current) (back?.isConnected ? back : recButton.current)?.focus();
    }
    if (!drawerOpen) switching.current = false;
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

  /**
   * Se a lista nova não chegou, o foco pendente não espera a próxima carga (que viria quando o usuário já está
   * em outro lugar): vai já para o título da tela.
   */
  function settlePendingFocus(list: "deliveries" | "trash", loaded: boolean, fallbackId: string) {
    if (loaded || pendingFocus.current?.list !== list) return;
    pendingFocus.current = null;
    document.getElementById(fallbackId)?.focus();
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

  // D-01: enquanto a contagem de Resultados não chega, a confirmação ainda não abre (para já abrir com a frase),
  // mas o teclado já fica com ela: Tab e Shift+Tab ficam guardados e são aplicados ao abrir, Enter e espaço
  // não agem na página, e Esc cancela. Nada confirma antes da contagem.
  const pendingTabs = useRef(0);
  const stopWaiting = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (toDelete === null) return;
    // Só agora a confirmação tem o foco: até aqui o teclado continua guardado.
    stopWaiting.current?.();
    if (pendingTabs.current === 0) return;
    const buttons = [...document.querySelectorAll<HTMLElement>(".cf.open .fa button")];
    const at = pendingTabs.current % buttons.length;
    pendingTabs.current = 0;
    buttons[(at + buttons.length) % buttons.length]?.focus();
  }, [toDelete]);
  useEffect(() => () => stopWaiting.current?.(), []);

  function askDelete(delivery: Delivery) {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    deleteTarget.current = delivery.id;
    pendingTabs.current = 0;
    stopWaiting.current?.();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Tab") pendingTabs.current += event.shiftKey ? -1 : 1;
      else if (event.key === "Escape") {
        deleteTarget.current = null;
        stopWaiting.current?.();
      } else if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
    };
    addEventListener("keydown", onKey, true);
    stopWaiting.current = () => {
      removeEventListener("keydown", onKey, true);
      stopWaiting.current = null;
    };
    // 702: sem Resultados ligados, a confirmação abre na hora (não há mais contagem a esperar).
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
      const restored = await api.restore(item);
      focusNext("trash", "[data-rest]", Math.max(index, 0), "h-lixeira");
      showToast(restored?.deliveries ? restoredOutcomeToast(restored) : (RESTORED[item.kind] ?? "Item restaurado."));
    } catch (err) {
      showToast(messageOf(err));
    } finally {
      setRestoring(null);
      settlePendingFocus("trash", (await load()).trash, "h-lixeira");
    }
  }

  const modalOpen = drawerOpen || toDelete !== null || kinds.modalOpen;

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDrawer();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [drawerOpen, closeDrawer]);

  const kindView = RECORD_KINDS.find((k) => k.hash === view || (view === "competencia" && k.kind === "competency"));
  const inProgressCourses = new Set(
    (kinds.itemsOf("course") ?? []).filter((c) => c.status === "in_progress").map((c) => c.id),
  );

  /** "Novo registro": na tela de um tipo (ex.: Feedbacks) já abre nele; nas outras, na Entrega. */
  function openRegister() {
    if (kindView) kinds.openNew(kindView.kind);
    else setDrawerOpen(true);
  }
  function pickKind(kind: RegisterKind) {
    switching.current = true;
    if (kind === "delivery") {
      kinds.close();
      setDrawerOpen(true);
    } else {
      closeDrawer();
      kinds.openNew(kind);
    }
  }
  function switcher(current: RegisterKind) {
    return <KindSwitch current={current} kinds={REGISTER_KINDS} onPick={pickKind} />;
  }

  function onSaved(delivery: Delivery, seconds: number, edited: boolean) {
    closeDrawer();
    load();
    // Ao editar, o título novo já aparece na lista; o aviso não o repete.
    showToast(edited ? "Entrega atualizada." : `Entrega “${delivery.title}” salva em ${seconds}s`);
  }

  const year = dashboard?.year ?? yearRef.current;

  /** Ticket 403: troca o ano do Painel. Se a busca falha, volta ao ano que está na tela (os dados ficam). */
  const changeYear = async (next: number) => {
    const before = yearRef.current;
    yearRef.current = next;
    const { deliveries: ok } = await load();
    if (!ok) yearRef.current = before;
  };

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
            <ThemeMenu />
            <button ref={recButton} className="rec" type="button" aria-haspopup="dialog" onClick={openRegister}>
              <span className="disc" aria-hidden="true">
                +
              </span>
              Novo registro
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
              <a href="#preparar" aria-current={view === "preparar" ? "page" : undefined}>
                Preparar 1:1
              </a>
            </div>
            <div className="g">
              <span className="gl">Registros</span>
              <a href="#entregas" aria-current={view === "entregas" ? "page" : undefined}>
                Entregas
              </a>
              {REGISTROS.map((k) => (
                <a key={k.kind} href={`#${k.hash}`} aria-current={view === k.hash ? "page" : undefined}>
                  {k.pluralLabel}
                </a>
              ))}
            </div>
            <div className="g">
              <span className="gl">Crescimento</span>
              {CRESCIMENTO.map((k) => (
                <a
                  key={k.kind}
                  href={`#${k.hash}`}
                  aria-current={
                    view === k.hash || (view === "competencia" && k.kind === "competency") ? "page" : undefined
                  }
                >
                  {k.pluralLabel}
                </a>
              ))}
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
            <PdiView onToast={showToast} onModalChange={setPdiModal} onChanged={load} />
          ) : view === "preparar" ? (
            <PrepareView />
          ) : view === "painel" ? (
            <Panel
              dashboard={dashboard}
              year={year}
              error={loadError}
              onToast={showToast}
              onChanged={load}
              onYear={changeYear}
              onRegisterAppraisal={() => kinds.openNew("appraisal")}
            />
          ) : view === "competencia" ? (
            <CompetencyDetail
              key={location.hash}
              id={detailId()}
              version={kinds.itemsOf("competency")}
              inProgressCourses={inProgressCourses}
              onEdit={(item) => kinds.edit("competency", item)}
              onDelete={(item) =>
                kinds.askDelete("competency", item, () => {
                  location.hash = "#competencias";
                })
              }
            />
          ) : kindView ? (
            kinds.renderList(kindView)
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
      {kinds.modals}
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
