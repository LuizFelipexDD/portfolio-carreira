// Ticket 502 · Helpers dos testes de tela: Editar e Excluir das listas de registros ficam no menu de 3 pontinhos.
// Os testes antigos que clicavam em "Editar X" / "Apagar X" passam por aqui, conferindo o mesmo comportamento.
import type { Page } from "@playwright/test";

export type RecordKind = "Entrega" | "Feedback" | "Resultado" | "Curso";
const ARTICLE: Record<RecordKind, string> = { Entrega: "da", Feedback: "do", Resultado: "do", Curso: "do" };

/** Botão de 3 pontinhos da linha: "Opções da Entrega X", "Opções do Feedback X"… */
export const dots = (page: Page, kind: RecordKind, title: string) =>
  page.getByRole("button", { name: `Opções ${ARTICLE[kind]} ${kind} ${title}`, exact: true });

/** Abre o menu da linha e escolhe "Editar" ou "Excluir" com o mouse. */
export async function choose(page: Page, kind: RecordKind, title: string, item: "Editar" | "Excluir") {
  await dots(page, kind, title).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}

/** Mesmo caminho pelo teclado: foco nos pontinhos, Enter abre, setas até o item, Enter escolhe. */
export async function chooseByKeyboard(page: Page, kind: RecordKind, title: string, item: "Editar" | "Excluir") {
  await dots(page, kind, title).focus();
  await page.keyboard.press("Enter");
  if (item === "Excluir") await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
}
