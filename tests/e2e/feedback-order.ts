// Ticket 701 · Apoio: lê a ordem em que o texto de um Feedback aparece na tela e no DOM (a ordem de leitura do leitor de tela).
import type { Locator } from "@playwright/test";

export type Spot = { text: string; top: number; left: number };

/** Os trechos de texto do item, na ordem do DOM, cada um com a posição na tela. */
export async function textSpots(item: Locator): Promise<Spot[]> {
  return item.evaluate((root) => {
    const spots: Spot[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
      if (text === "") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      spots.push({ text, top: Math.round(box.top), left: Math.round(box.left) });
    }
    return spots;
  });
}

/** Posição (no DOM) do 1º trecho que casa; -1 se não há. */
export const domIndex = (spots: Spot[], needle: string | RegExp) =>
  spots.findIndex((s) => (typeof needle === "string" ? s.text.includes(needle) : needle.test(s.text)));

/** Devolve, para cada pista, se ela existe e se vem depois da anterior no DOM e na tela (de cima para baixo e da esquerda para a direita). */
export function orderProblems(spots: Spot[], needles: Array<string | RegExp>): string[] {
  const problems: string[] = [];
  let previous: Spot | undefined;
  let previousIndex = -1;
  for (const needle of needles) {
    const index = domIndex(spots, needle);
    if (index < 0) {
      problems.push(`não achei ${String(needle)} em: ${spots.map((s) => s.text).join(" | ")}`);
      continue;
    }
    const spot = spots[index] as Spot;
    if (index <= previousIndex) problems.push(`${String(needle)} vem antes no DOM do que devia`);
    if (
      previous &&
      (spot.top < previous.top - 2 || (Math.abs(spot.top - previous.top) <= 4 && spot.left < previous.left))
    )
      problems.push(`${String(needle)} aparece antes na tela do que devia`);
    previous = spot;
    previousIndex = index;
  }
  return problems;
}

/** true se algum elemento do item ou ele mesmo reordena com CSS (order diferente de 0, ou direção invertida). */
export async function usesCssReorder(item: Locator): Promise<string[]> {
  return item.evaluate((root) => {
    const found: string[] = [];
    for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
      const style = getComputedStyle(el);
      if (style.order !== "0") found.push(`${el.tagName}.${el.className} order:${style.order}`);
      if (style.flexDirection.endsWith("reverse")) found.push(`${el.tagName}.${el.className} ${style.flexDirection}`);
    }
    return found;
  });
}
