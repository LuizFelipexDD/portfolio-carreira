// Ticket 604a · cópia de segurança antes de toda gravação da IA + dois processos (critérios 5 e 7). Escrito ANTES do código.
// Contrato: ia/AAAA-MM-DD_HHMMSS/ dentro da pasta de cópias; relógio injetável; ADR 0010.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openPortfolio } from "../core/index.ts";
import { PDF } from "../testing/attachment-fixtures.ts";
import { call, makeRig, type Rig } from "../testing/mcp-writes.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";

setSlowIoTimeout();

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig("604a-backup");
});
afterEach(async () => {
  await rig.close();
});

const iaDir = () => join(rig.backupDir, "ia");
const iaFolders = () => (existsSync(iaDir()) ? readdirSync(iaDir()).sort() : []);
const minutes = (n: number) => {
  rig.clock.now = new Date(rig.clock.now.getTime() + n * 60_000);
};
const create = (title: string) =>
  call(rig.client, "create_item", { kind: "delivery", data: { date: "2026-12-01", title } });
const count = () => rig.portfolio.deliveries.list().length;

describe("604a · Cópia antes de gravar (critério 5)", () => {
  it("1ª gravação cria ia/<data>/ com o banco e o manifesto, e a cópia tem o estado de ANTES da gravação", async () => {
    expect((await create("A")).isError).toBe(false);
    const folders = iaFolders();
    expect(folders).toHaveLength(1);
    expect(folders[0]).toMatch(/^2026-12-12_090000$/);
    const files = readdirSync(join(iaDir(), folders[0] as string));
    expect(files).toEqual(expect.arrayContaining(["portfolio.db"]));
    expect(files.some((f) => /manifest/i.test(f))).toBe(true);
    const copy = openPortfolio({ dataDir: join(iaDir(), folders[0] as string) });
    try {
      expect(copy.deliveries.list()).toHaveLength(0); // ainda sem a Entrega A
    } finally {
      copy.close();
    }
  });

  it("outra gravação 10 min depois não cria cópia; 61 min depois cria", async () => {
    await create("A");
    minutes(10);
    await create("B");
    expect(iaFolders()).toHaveLength(1);
    minutes(51); // 61 min desde a 1ª
    await create("C");
    expect(iaFolders()).toHaveLength(2);
  });

  it("apagar e restaurar também tiram cópia (toda chamada que grava), mas leitura não", async () => {
    await call(rig.client, "list_items", { kind: "delivery" });
    expect(iaFolders()).toHaveLength(0);
    const seeded = rig.portfolio.deliveries.create({ date: "2026-12-01", title: "Semente" });
    await call(rig.client, "delete_item", { kind: "delivery", id: seeded.id });
    expect(iaFolders()).toHaveLength(1);
    minutes(61);
    await call(rig.client, "restore_item", { kind: "delivery", id: seeded.id });
    expect(iaFolders()).toHaveLength(2);
  });

  it("chamada que falha na validação não precisa de cópia nova e não grava nada", async () => {
    const r = await call(rig.client, "create_item", { kind: "delivery", data: { date: "2026-12-01", title: "" } });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("título");
    expect(r.text).not.toMatch(/MCP error|not found/);
    expect(count()).toBe(0);
  });

  it("com 35 cópias do usuário na pasta, 15 gravações (relógio andando) mantêm as mesmas 30 do topo e ia/ guarda só 10", async () => {
    for (let i = 0; i < 35; i++) {
      const day = String(i + 1).padStart(2, "0");
      const month = i < 28 ? "10" : "11";
      const dir = join(rig.backupDir, `2026-${month}-${i < 28 ? day : String(i - 27).padStart(2, "0")}_120000`);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "portfolio.db"), "x");
    }
    const topBefore = readdirSync(rig.backupDir)
      .filter((n) => n !== "ia")
      .sort();
    expect(topBefore).toHaveLength(35);
    for (let i = 0; i < 15; i++) {
      expect((await create(`G${i}`)).isError).toBe(false);
      minutes(61);
    }
    expect(iaFolders()).toHaveLength(10);
    expect(iaFolders()).toEqual(iaFolders().slice().sort());
    expect(
      readdirSync(rig.backupDir)
        .filter((n) => n !== "ia")
        .sort(),
    ).toEqual(topBefore); // ia/ nunca poda as do usuário
    expect(count()).toBe(15);
  });

  it("cópia que falha (pasta de cópias é um arquivo): erro em português e nada é gravado", async () => {
    const asFile = join(rig.root, "nao-e-pasta");
    writeFileSync(asFile, "oi");
    const c = await rig.connect({ backupDir: asFile });
    const r = await call(c, "create_item", { kind: "delivery", data: { date: "2026-12-01", title: "A" } });
    expect(r.isError).toBe(true);
    expect(r.text).toBe(
      "Não consegui fazer a cópia de segurança antes de gravar, então não gravei nada. Confira se o sistema está ligado e se a pasta de cópias tem espaço.",
    );
    expect(count()).toBe(0);
    for (const [tool, args] of [
      ["update_item", { id: 1, data: { title: "x" } }],
      ["delete_item", { id: 1 }],
      ["restore_item", { id: 1 }],
    ] as const) {
      const seeded = rig.portfolio.deliveries.create({ date: "2026-12-01", title: "S" });
      const out = await call(c, tool, { kind: "delivery", ...args, id: seeded.id });
      expect(out.isError, tool).toBe(true);
      expect(rig.portfolio.deliveries.list().find((d) => d.id === seeded.id)?.title, tool).toBe("S");
      expect(rig.portfolio.trash.list()).toHaveLength(0);
    }
  });

  it("a cópia ia/ leva os anexos (e a IA apagar o Curso não toca no arquivo do anexo)", async () => {
    const course = rig.portfolio.courses.create({ name: "Com anexo", status: "in_progress" });
    rig.portfolio.attachments.save("course", course.id, PDF, "certificado.pdf");
    const live = readdirSync(join(rig.dataDir, "attachments")).filter((n) => !n.startsWith("."));
    expect(live).toHaveLength(1);
    expect(
      (await call(rig.client, "create_item", { kind: "delivery", data: { date: "2026-12-01", title: "A" } })).isError,
    ).toBe(false);
    const folder = iaFolders()[0] as string;
    expect(readdirSync(join(iaDir(), folder, "attachments"))).toEqual(live);
    await call(rig.client, "delete_item", { kind: "course", id: course.id });
    expect(readdirSync(join(rig.dataDir, "attachments")).filter((n) => !n.startsWith("."))).toEqual(live);
  });

  it("sem pasta de cópias configurada: não grava (a IA nunca grava sem rede de segurança); a leitura continua", async () => {
    const c = await rig.connect({ omitBackupDir: true });
    const r = await call(c, "create_item", { kind: "delivery", data: { date: "2026-12-01", title: "A" } });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/cópia de segurança/);
    expect(count()).toBe(0);
    expect((await call(c, "list_items", { kind: "delivery" })).isError).toBe(false);
  });
});

describe("604a · Dois processos (critério 7)", () => {
  it("duas conexões ao mesmo banco gravando 50 vezes cada ao mesmo tempo: 100 itens, nenhum SQLITE_BUSY", async () => {
    const a = await rig.connect({ own: true });
    const b = await rig.connect({ own: true });
    const run = async (c: typeof a, tag: string) => {
      const out = [];
      for (let i = 0; i < 50; i++)
        out.push(await call(c, "create_item", { kind: "delivery", data: { date: "2026-12-01", title: `${tag}${i}` } }));
      return out;
    };
    const [ra, rb] = await Promise.all([run(a, "A"), run(b, "B")]);
    const failed = [...ra, ...rb].filter((r) => r.isError);
    expect(failed.map((r) => r.text)).toEqual([]);
    expect(rig.portfolio.deliveries.list()).toHaveLength(100);
  });
});
