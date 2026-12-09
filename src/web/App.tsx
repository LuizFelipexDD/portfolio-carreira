import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api, type Dashboard, type Delivery } from "./api.ts";
import { Deliveries } from "./Deliveries.tsx";
import { greetingDate } from "./format.ts";
import { Panel } from "./Panel.tsx";
import { RecordDrawer } from "./RecordDrawer.tsx";

type View = "painel" | "entregas";

const readView = (): View => (location.hash === "#entregas" ? "entregas" : "painel");
const messageOf = (err: unknown) => (err instanceof ApiError ? err.message : "Não foi possível carregar os dados.");

export function App() {
  const [view, setView] = useState<View>(readView);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState("");
  const recButton = useRef<HTMLButtonElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      const [dash, list] = await Promise.all([api.dashboard(), api.deliveries()]);
      setDashboard(dash);
      setDeliveries(list);
      setLoadError(null);
    } catch (err) {
      setLoadError(messageOf(err));
    }
  }, []);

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

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  // Ao fechar, o foco volta para "+ Registrar" depois que a página deixa de ser inert.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !drawerOpen) recButton.current?.focus();
    wasOpen.current = drawerOpen;
  }, [drawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDrawer();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [drawerOpen, closeDrawer]);

  function onSaved(delivery: Delivery, seconds: number) {
    closeDrawer();
    load();
    setToast(`Entrega “${delivery.title}” salva em ${seconds}s`);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3500);
  }

  const year = dashboard?.year ?? new Date().getFullYear();

  return (
    <>
      {/* Botão, não link: o hash é a navegação, então pular só leva o foco ao <main>. */}
      <button
        className="skip"
        type="button"
        inert={drawerOpen}
        onClick={() => document.getElementById("conteudo")?.focus()}
      >
        Pular para o conteúdo
      </button>
      <div className="wrap" inert={drawerOpen}>
        <header>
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
            </div>
            <div className="g">
              <span className="gl">Registros</span>
              <a href="#entregas" aria-current={view === "entregas" ? "page" : undefined}>
                Entregas
              </a>
            </div>
          </nav>
        </header>
        <main id="conteudo" tabIndex={-1}>
          {view === "painel" ? (
            <Panel dashboard={dashboard} year={year} error={loadError} />
          ) : (
            <Deliveries deliveries={deliveries} error={loadError} />
          )}
        </main>
      </div>
      <RecordDrawer open={drawerOpen} onClose={closeDrawer} onSaved={onSaved} />
      <div className={toast ? "toast on" : "toast"} role="status">
        {toast}
      </div>
    </>
  );
}
