// Ticket 702 (ADR 0011): funde os Resultados antigos (outcome) na Entrega. Uma transação IMMEDIATE só:
// falhou no meio, nada fica pela metade e a próxima abertura termina o serviço. Rodar de novo não duplica (merged_at).
import type Database from "better-sqlite3";

const TITLE_MAX = 100;
const graphemes = new Intl.Segmenter("pt-BR", { granularity: "grapheme" });

/** Título da Entrega nova: a 1ª linha, até 100 letras visíveis; mais longa, corta no último espaço e ganha "…". */
export function titleFromDescription(description: string): string {
  const line = (description.split("\n")[0] ?? "").trim() || description.trim();
  const parts = Array.from(graphemes.segment(line), (s) => s.segment);
  if (parts.length <= TITLE_MAX) return line;
  const head = parts.slice(0, TITLE_MAX).join("");
  const space = head.lastIndexOf(" ");
  const cut = space > 0 ? head.slice(0, space) : parts.slice(0, TITLE_MAX - 1).join("");
  return `${cut}…`;
}

type OutcomeRow = {
  id: number;
  date: string;
  description: string;
  metric: string | null;
  created_at: string;
  updated_at: string;
};

/** O que cada Resultado fundido virou: os títulos das Entregas que receberam o texto. */
export type MergedOutcome = {
  outcomeId: number;
  deliveryTitles: string[];
  /** As mesmas Entregas, com a marca de quem está na Lixeira (para avisar na frase). */
  deliveries: { title: string; inTrash: boolean }[];
};

/** Frase de restauração em português (tela e IA): para qual Entrega o texto foi, e se ela está na Lixeira. */
export function restoredOutcomeText(merged: MergedOutcome): string {
  const one = merged.deliveries.length === 1;
  const names = merged.deliveries.map((d) => `"${d.title}"${d.inTrash ? " (ela está na Lixeira)" : ""}`).join(", ");
  return `o texto entrou no Resultado da${one ? "" : "s"} Entrega${one ? "" : "s"} ${names}.`;
}

const append = (current: string | null, extra: string | null) =>
  extra === null ? current : current === null || current === "" ? extra : `${current}\n${extra}`;

/**
 * Funde os Resultados ativos com merged_at IS NULL (com ids, só esses). Ligado a Entregas (ativas ou na Lixeira):
 * o texto entra no fim de result, uma linha por Resultado, do mais antigo ao mais novo; a métrica do mesmo jeito.
 * Sem Entrega: vira uma Entrega nova com a data e os carimbos dele. Marca merged_at = now.
 */
export function mergeOutcomes(db: Database.Database, now: Date, ids?: number[]): MergedOutcome[] {
  const pending = db.prepare<[], OutcomeRow>(
    `SELECT id, date, description, metric, created_at, updated_at FROM outcome
     WHERE merged_at IS NULL AND deleted_at IS NULL ORDER BY date, id`,
  );
  const links = db.prepare<
    [number],
    { id: number; title: string; result: string | null; result_metric: string | null; deleted_at: string | null }
  >(
    `SELECT d.id, d.title, d.result, d.result_metric, d.deleted_at FROM outcome_delivery l
     JOIN delivery d ON d.id = l.delivery_id WHERE l.outcome_id = ? ORDER BY d.id`,
  );
  const setResult = db.prepare<[string | null, string | null, number]>(
    "UPDATE delivery SET result = ?, result_metric = ? WHERE id = ?",
  );
  const insert = db.prepare<[string, string, string, string | null, string, string]>(
    `INSERT INTO delivery (date, title, result, result_metric, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const mark = db.prepare<[string, number]>("UPDATE outcome SET merged_at = ? WHERE id = ?");
  const only = ids === undefined ? null : new Set(ids);
  const stamp = now.toISOString();

  return db
    .transaction(() => {
      const merged: MergedOutcome[] = [];
      for (const o of pending.all()) {
        if (only && !only.has(o.id)) continue;
        const targets = links.all(o.id);
        if (targets.length === 0) {
          const title = titleFromDescription(o.description);
          insert.run(o.date, title, o.description, o.metric, o.created_at, o.updated_at);
          merged.push({ outcomeId: o.id, deliveryTitles: [title], deliveries: [{ title, inTrash: false }] });
        } else {
          for (const d of targets)
            setResult.run(append(d.result, o.description), append(d.result_metric, o.metric), d.id);
          merged.push({
            outcomeId: o.id,
            deliveryTitles: targets.map((d) => d.title),
            deliveries: targets.map((d) => ({ title: d.title, inTrash: d.deleted_at !== null })),
          });
        }
        mark.run(stamp, o.id);
      }
      return merged;
    })
    .immediate();
}
