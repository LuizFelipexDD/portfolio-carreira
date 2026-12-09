import { type BackupResult, backupDatabase } from "./backup.ts";
import { openDatabase } from "./db.ts";
import { DeliveryInput, parse, Year } from "./schemas.ts";
import { createTrash } from "./trash.ts";

export { type BackupResult, backupDirFor } from "./backup.ts";
export { isValidationError, ValidationError } from "./errors.ts";
export { MESSAGES } from "./schemas.ts";
export { TRASH_RETENTION_DAYS, type TrashItem, type TrashKind } from "./trash.ts";

/** Valida um ano vindo de fora (ex.: ?year= da URL). Lança ValidationError em fields.year. */
export const parseYear = (value: unknown): number => parse(Year, value, "year");

/** Entrega (GLOSSARY). */
export type Delivery = {
  id: number;
  date: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};

export type Dashboard = {
  counters: { deliveries: number };
};

export type ListOptions = { year?: number };

type DeliveryRow = { id: number; date: string; title: string; created_at: string; updated_at: string };

const toDelivery = (row: DeliveryRow): Delivery => ({
  id: row.id,
  date: row.date,
  title: row.title,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Qualquer coisa que não seja um objeto simples (array, texto, null) vira {}, e cai nas mensagens em português dos campos. */
const asObject = (input: unknown): object =>
  typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};

/** Intervalo AAAA-MM-DD do ano, para filtrar por date (texto ordenável). */
const yearRange = (year: number) => ({ from: `${year}-01-01`, to: `${year}-12-31` });

/** Abre o Portfólio de Carreira na pasta de dados. Único ponto que toca no banco (ARCHITECTURE, regra 1). */
export function openPortfolio({ dataDir }: { dataDir: string }) {
  const db = openDatabase(dataDir);

  const insert = db.prepare<[string, string, string, string], DeliveryRow>(
    `INSERT INTO delivery (date, title, created_at, updated_at) VALUES (?, ?, ?, ?)
     RETURNING id, date, title, created_at, updated_at`,
  );
  const listAll = db.prepare<[], DeliveryRow>(
    `SELECT id, date, title, created_at, updated_at FROM delivery
     WHERE deleted_at IS NULL ORDER BY date DESC, id DESC`,
  );
  const listByYear = db.prepare<[string, string], DeliveryRow>(
    `SELECT id, date, title, created_at, updated_at FROM delivery
     WHERE deleted_at IS NULL AND date BETWEEN ? AND ? ORDER BY date DESC, id DESC`,
  );
  const countByYear = db.prepare<[string, string], { n: number }>(
    "SELECT count(*) AS n FROM delivery WHERE deleted_at IS NULL AND date BETWEEN ? AND ?",
  );
  const markDeleted = db.prepare<[string, string, number]>(
    "UPDATE delivery SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
  );
  const updateActive = db.prepare<[string, string, string, number], DeliveryRow>(
    `UPDATE delivery SET date = ?, title = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL
     RETURNING id, date, title, created_at, updated_at`,
  );

  const deliveries = {
    create(input: unknown): Delivery {
      const { date, title } = parse(DeliveryInput, asObject(input));
      const now = new Date().toISOString();
      const row = insert.get(date, title, now, now);
      if (!row) throw new Error("A Entrega não foi gravada.");
      return toDelivery(row);
    },

    list(options: ListOptions = {}): Delivery[] {
      if (options.year === undefined) return listAll.all().map(toDelivery);
      const { from, to } = yearRange(parse(Year, options.year, "year"));
      return listByYear.all(from, to).map(toDelivery);
    },

    /** Apagar nunca apaga: só preenche deleted_at (Lixeira, ARCHITECTURE regra 4). */
    remove(id: number): boolean {
      const now = new Date().toISOString();
      return markDeleted.run(now, now, id).changes > 0;
    },

    /** Edita título e data. null se a Entrega não existe ou está na Lixeira (só leitura). */
    update(id: number, input: unknown): Delivery | null {
      const { date, title } = parse(DeliveryInput, asObject(input));
      const row = updateActive.get(date, title, new Date().toISOString(), id);
      return row ? toDelivery(row) : null;
    },
  };

  return {
    deliveries,

    /** Lixeira (ADR 0002). purge só pelo servidor, na partida, depois da cópia (ticket 101). */
    trash: createTrash(db),

    dashboard(year: number): Dashboard {
      const { from, to } = yearRange(parse(Year, year, "year"));
      return { counters: { deliveries: countByYear.get(from, to)?.n ?? 0 } };
    },

    /** Backup em backupDir/AAAA-MM-DD_HHMMSS/ (ADR 0003). Mantém os 30 mais recentes. */
    backup(backupDir: string, options: { now?: Date } = {}): Promise<BackupResult> {
      return backupDatabase(db, backupDir, options.now ?? new Date());
    },

    close(): void {
      if (db.open) db.close();
    },
  };
}

export type Portfolio = ReturnType<typeof openPortfolio>;
