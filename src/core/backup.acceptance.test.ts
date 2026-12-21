// Ticket 003 · Testes de aceitação do backup na costura do Core (Vitest, pastas temporárias).
// Contrato em docs/specs/tests/003.md: portfolio.backup(backupDir, { now }) cria backupDir/AAAA-MM-DD_HHMMSS/
// com portfolio.db e manifest.json e mantém só os 30 backups mais recentes.
// Nunca grava na pasta backups/ do projeto: dados e backups ficam em mkdtemp.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { openPortfolio, type Portfolio } from "./index.ts";

setSlowIoTimeout();

const NAME = /^\d{4}-\d{2}-\d{2}_\d{6}$/;

let root: string;
let dataDir: string;
let backupDir: string;
const opened: Portfolio[] = [];

function open(dir: string): Portfolio {
  const p = openPortfolio({ dataDir: dir });
  opened.push(p);
  return p;
}

/** Abre a cópia numa pasta à parte, para não criar -wal/-shm dentro do backup. */
function openCopy(backupFolder: string): Portfolio {
  const dir = join(root, `copy-${opened.length}`);
  mkdirSync(dir);
  copyFileSync(join(backupFolder, "portfolio.db"), join(dir, "portfolio.db"));
  return open(dir);
}

/** Hora local: o nome da pasta usa o fuso do processo (TZ, ADR 0003). */
const at = (y: number, mo: number, d: number, h: number, mi: number, s: number) => new Date(y, mo - 1, d, h, mi, s);

const pad = (n: number) => String(n).padStart(2, "0");
const nameOf = (t: Date) =>
  `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}_${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}`;

const folders = () => readdirSync(backupDir).sort();

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portfolio-003-core-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
});

afterEach(() => {
  for (const p of opened.splice(0)) p.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("003 · Core · backup", () => {
  describe("Critério 1 · o backup cria uma pasta nova que abre e tem as mesmas Entregas", () => {
    it("Dado 2 Entregas e 1 na Lixeira, quando faço o backup, então aparece a pasta AAAA-MM-DD_HHMMSS com portfolio.db e manifest.json, e a cópia lista as mesmas Entregas", async () => {
      const p = open(dataDir);
      p.deliveries.create({ date: "2026-03-10", title: "Migrei o faturamento" });
      const trashed = p.deliveries.create({ date: "2026-06-01", title: "Rascunho apagado" });
      p.deliveries.create({ date: "2026-11-20", title: "Lancei o painel" });
      p.deliveries.remove(trashed.id);
      const now = at(2026, 12, 9, 13, 5, 7);

      const result = await p.backup(backupDir, { now });

      expect(result.name).toBe("2026-12-09_130507");
      expect(result.path).toBe(join(backupDir, "2026-12-09_130507"));
      expect(folders()).toEqual(["2026-12-09_130507"]);
      expect(existsSync(join(result.path, "portfolio.db"))).toBe(true);

      const manifest = JSON.parse(readFileSync(join(result.path, "manifest.json"), "utf8"));
      expect(manifest).toMatchObject({ createdAt: now.toISOString(), counts: { deliveries: 2 } });
      expect(typeof manifest.schemaVersion).toBe("number");

      const copy = openCopy(result.path);
      expect(copy.deliveries.list().map(({ date, title }) => ({ date, title }))).toEqual(
        p.deliveries.list().map(({ date, title }) => ({ date, title })),
      );
      // A Lixeira vai junto e continua escondida na cópia.
      expect(copy.deliveries.list().map((d) => d.title)).toEqual(["Lancei o painel", "Migrei o faturamento"]);
      expect(copy.deliveries.remove(trashed.id)).toBe(false);
    });

    it("Dado um Portfólio sem Entregas, quando faço o backup, então a cópia abre e está vazia", async () => {
      const p = open(dataDir);

      const result = await p.backup(backupDir, { now: at(2026, 1, 2, 3, 4, 5) });

      expect(result.name).toBe("2026-01-02_030405");
      expect(openCopy(result.path).deliveries.list()).toEqual([]);
    });
  });

  describe("Critério 2 · ficam só os 30 backups mais recentes", () => {
    // ADR 0003: "ficam os 30 backups mais recentes". Os antigos são criados à mão, só com o nome no formato.
    function seedOldBackups(count: number): string[] {
      mkdirSync(backupDir, { recursive: true });
      const names: string[] = [];
      for (let i = 0; i < count; i++) {
        const name = nameOf(at(2026, 1, 1 + i, 8, 0, 0));
        mkdirSync(join(backupDir, name));
        writeFileSync(join(backupDir, name, "portfolio.db"), "");
        names.push(name);
      }
      return names;
    }

    it("Dado 30 backups, quando sai um novo, então o mais antigo é removido e ficam 30", async () => {
      const old = seedOldBackups(30);
      const p = open(dataDir);

      const result = await p.backup(backupDir, { now: at(2026, 12, 9, 13, 5, 7) });

      expect(folders()).toHaveLength(30);
      expect(folders()).not.toContain(old[0]);
      expect(folders()).toEqual([...old.slice(1), result.name].sort());
    });

    it("Dado 31 backups, quando sai um novo, então ficam os 30 mais recentes (o novo e os 29 anteriores)", async () => {
      const old = seedOldBackups(31);
      const p = open(dataDir);

      const result = await p.backup(backupDir, { now: at(2026, 12, 9, 13, 5, 7) });

      expect(folders()).toHaveLength(30);
      expect(folders()).toEqual([...old.slice(2), result.name].sort());
    });

    it("Dado pastas e arquivos fora do formato de nome, quando a limpeza roda, então eles não são apagados nem contam entre os 30", async () => {
      const old = seedOldBackups(30);
      const foreign = ["notas", "2026-12-09", "meu-backup", "2026-01-01_0800"];
      for (const name of foreign) mkdirSync(join(backupDir, name));
      writeFileSync(join(backupDir, "LEIA-ME.txt"), "pasta do usuário");
      const p = open(dataDir);

      const result = await p.backup(backupDir, { now: at(2026, 12, 9, 13, 5, 7) });

      const all = folders();
      for (const name of [...foreign, "LEIA-ME.txt"]) expect(all).toContain(name);
      const backups = all.filter((n) => NAME.test(n) || n.startsWith(`${result.name}-`));
      expect(backups).toEqual([...old.slice(1), result.name].sort());
    });
  });

  describe("Casos extras", () => {
    it("Dado um backup feito, quando continuo usando o Portfólio, então os dados originais seguem iguais e a cópia não muda", async () => {
      const p = open(dataDir);
      p.deliveries.create({ date: "2026-03-10", title: "Migrei o faturamento" });
      const before = p.deliveries.list();

      const result = await p.backup(backupDir, { now: at(2026, 12, 9, 13, 5, 7) });

      expect(p.deliveries.list()).toEqual(before);
      p.deliveries.create({ date: "2026-11-20", title: "Depois do backup" });
      expect(p.deliveries.list().map((d) => d.title)).toEqual(["Depois do backup", "Migrei o faturamento"]);
      expect(
        openCopy(result.path)
          .deliveries.list()
          .map((d) => d.title),
      ).toEqual(["Migrei o faturamento"]);

      // Reabrir a pasta de dados original também mostra tudo.
      p.close();
      expect(
        open(dataDir)
          .deliveries.list()
          .map((d) => d.title),
      ).toEqual(["Depois do backup", "Migrei o faturamento"]);
    });

    it("Dado dois backups no mesmo segundo, quando faço o segundo, então o primeiro não é sobrescrito e o segundo ganha um nome próprio", async () => {
      const p = open(dataDir);
      p.deliveries.create({ date: "2026-03-10", title: "Primeira" });
      const now = at(2026, 12, 9, 13, 5, 7);
      const first = await p.backup(backupDir, { now });
      p.deliveries.create({ date: "2026-11-20", title: "Segunda" });

      const second = await p.backup(backupDir, { now });

      expect(first.name).toBe("2026-12-09_130507");
      expect(second.name).not.toBe(first.name);
      expect(second.name).toMatch(/^2026-12-09_130507-\d+$/);
      expect(folders()).toEqual([first.name, second.name].sort());
      expect(
        openCopy(first.path)
          .deliveries.list()
          .map((d) => d.title),
      ).toEqual(["Primeira"]);
      expect(
        openCopy(second.path)
          .deliveries.list()
          .map((d) => d.title),
      ).toEqual(["Segunda", "Primeira"]);
    });

    it("Dado que a pasta de backups não pode ser gravada, quando faço o backup, então ele falha com erro e os dados originais não mudam", async () => {
      // Um arquivo no lugar da pasta: falha igual no Windows e no Linux.
      writeFileSync(backupDir, "não é pasta");
      const p = open(dataDir);
      p.deliveries.create({ date: "2026-03-10", title: "Migrei o faturamento" });

      await expect(p.backup(backupDir, { now: at(2026, 12, 9, 13, 5, 7) })).rejects.toThrow();

      expect(p.deliveries.list().map((d) => d.title)).toEqual(["Migrei o faturamento"]);
      expect(readFileSync(backupDir, "utf8")).toBe("não é pasta");
    });

    it("Dado a pasta de backups ainda não existe, quando faço o backup, então ela é criada", async () => {
      const deep = join(root, "nova", "backups");
      const p = open(dataDir);

      const result = await p.backup(deep, { now: at(2026, 12, 9, 13, 5, 7) });

      expect(readdirSync(deep)).toEqual([result.name]);
    });
  });
});
