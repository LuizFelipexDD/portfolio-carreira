// Ticket 503 · Tema antes da primeira pintura (sem piscar). Arquivo próprio: o servidor bloqueia script dentro do HTML.
// Escolha no localStorage, chave "theme" ("light" ou "dark"); Automático = sem a chave, segue o computador.
(() => {
  const root = document.documentElement;
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const saved = () => {
    try {
      const v = localStorage.getItem("theme");
      return v === "light" || v === "dark" ? v : null;
    } catch {
      return null;
    }
  };
  const apply = () => {
    // Troca sem animar cores: desliga transições por 2 quadros (critério 5).
    root.classList.add("theme-switching");
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
    const theme = saved() ?? (media.matches ? "dark" : "light");
    root.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#1c1916" : "#f7f3ec");
  };
  apply();
  media.addEventListener("change", apply);
  window.addEventListener("storage", (e) => {
    if (e.key === "theme" || e.key === null) apply();
  });
  window.__applyTheme = apply;
})();
