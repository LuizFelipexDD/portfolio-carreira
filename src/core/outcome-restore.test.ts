// 702 · Retrabalho 1: restaurar um Resultado diz para qual Entrega foi (e se ela está na Lixeira);
// um Resultado já fundido e depois apagado no M5 não sai da Lixeira escondido (resposta e efeito combinam).
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { openPortfolio, type Portfolio } from "./index.ts";
import { restoredOutcomeText } from "./outcome-merge.ts";

setSlowIoTimeout();

let dataDir: string;
let portfolio: Portfolio;
let db: Database.Database;
beforeEach(() => {
  mkdirSync(".tmp", { recursive: true });
  dataDir = mkdtempSync(join(".tmp", "fullstack-702-restore-"));
  portfolio = openPortfolio({ dataDir });
  db = new Database(join(dataDir, "portfolio.db"));
});
afterEach(() => {
  db.close();
  portfolio.close();
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const at = "2026-12-01T10:00:00.000Z";
function trashedOutcome(deliveryId: number, description: string, mergedAt: string | null = null): number {
  const id = Number(
    db
      .prepare(
        "INSERT INTO outcome (date, description, created_at, updated_at, deleted_at, merged_at) VALUES ('2026-12-01', ?, ?, ?, ?, ?)",
      )
      .run(description, at, at, at, mergedAt).lastInsertRowid,
  );
  db.prepare("INSERT INTO outcome_delivery (outcome_id, delivery_id) VALUES (?, ?)").run(id, deliveryId);
  return id;
}

describe("702 · restaurar Resultado", () => {
  it("diz a Entrega e avisa quando ela está na Lixeira", () => {
    const d = portfolio.deliveries.create({ date: "2026-12-01", title: "Migração do banco" });
    const id = trashedOutcome(d.id, "Cortou 30% do custo");
    portfolio.deliveries.remove(d.id);
    const merged = portfolio.trash.restoreOutcome(id);
    expect(merged?.deliveries).toEqual([{ title: "Migração do banco", inTrash: true }]);
    expect(restoredOutcomeText(merged as NonNullable<typeof merged>)).toBe(
      'o texto entrou no Resultado da Entrega "Migração do banco" (ela está na Lixeira).',
    );
  });

  it("fundido e depois apagado no M5: responde que não achou e continua apagado, sem mexer na Entrega", () => {
    const d = portfolio.deliveries.create({ date: "2026-12-01", title: "Entrega fundida" });
    const id = trashedOutcome(d.id, "Texto já fundido", at);
    const before = db.prepare("SELECT * FROM delivery WHERE id = ?").get(d.id);
    expect(portfolio.trash.restoreOutcome(id)).toBeNull();
    expect(portfolio.trash.restore("outcome", id)).toBe(false);
    expect(db.prepare("SELECT deleted_at FROM outcome WHERE id = ?").get(id)).toEqual({ deleted_at: at });
    expect(db.prepare("SELECT * FROM delivery WHERE id = ?").get(d.id)).toEqual(before);
  });
});
