// Ticket 603a · Cópias levam os anexos e restaurar a cópia os traz de volta (critério 5), escrito ANTES do código.
// Usa o buildApp (cópia da partida) e o restoreBackup do 606 (src/core/restore.ts). Tudo em pasta temporária (.tmp/).
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backupDatabase } from "../core/backup.ts";
import { openPortfolio } from "../core/index.ts";
import { restoreBackup } from "../core/restore.ts";
import { JPEG, listFiles, PDF, PNG, sha256 } from "../testing/attachment-fixtures.ts";
import { setSlowIoTimeout } from "../testing/slow-io.ts";
import { buildApp } from "./app.ts";

setSlowIoTimeout();

const PORT = 3603;
const HOST = `localhost:${PORT}`;
const ORIGIN = `http://localhost:${PORT}`;
const HOUR = 60 * 60 * 1000;
type App = Awaited<ReturnType<typeof buildApp>>;

let root: string;
let dataDir: string;
let backupDir: string;
let app: App;
let clock = new Date(2026, 11, 12, 9, 0, 0);
const open = () => buildApp({ dataDir, port: PORT, backupDir, now: () => clock });
const restart = async () => {
  await app.close();
  clock = new Date(clock.getTime() + HOUR);
  app = await open();
};
const json = (method: "POST" | "DELETE", url: string, payload: unknown = {}) =>
  app.inject({
    method,
    url,
    headers: { host: HOST, origin: ORIGIN, "content-type": "application/json" },
    payload: JSON.stringify(payload),
  });
const get = (url: string) => app.inject({ method: "GET", url, headers: { host: HOST } });
const put = (url: string, bytes: Buffer, type: string, name: string) =>
  app.inject({
    method: "PUT",
    url,
    headers: { host: HOST, origin: ORIGIN, "content-type": type, "x-file-name": encodeURIComponent(name) },
    payload: bytes,
  });
const copies = () => readdirSync(backupDir).sort();
const lastCopy = () => join(backupDir, copies().at(-1) as string);
const manifest = (dir: string) => JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-603a-backup-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
  clock = new Date(2026, 11, 12, 9, 0, 0);
  app = await open();
});
afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

/** Um Curso com PDF e uma Avaliação com PNG. Devolve os ids. */
async function seed() {
  const course = (await json("POST", "/api/courses", { name: "Kubernetes", status: "in_progress" })).json()
    .id as number;
  const appraisal = (await json("POST", "/api/appraisals", { cycle: "2026.2" })).json().id as number;
  expect([200, 201]).toContain(
    (await put(`/api/courses/${course}/attachment`, PDF, "application/pdf", "Certificado.pdf")).statusCode,
  );
  expect([200, 201]).toContain(
    (await put(`/api/appraisals/${appraisal}/attachment`, PNG, "image/png", "Avaliacao.png")).statusCode,
  );
  return { course, appraisal };
}

describe("603a · Cópia de segurança leva os anexos", () => {
  it("Critério 5 · A cópia da partida tem attachments/ com os mesmos sha256 da tabela, sem .tmp/, e o manifest conta certo", async () => {
    await seed();
    mkdirSync(join(dataDir, "attachments", ".tmp"), { recursive: true });
    writeFileSync(join(dataDir, "attachments", ".tmp", "pela-metade.part"), "lixo");
    await restart();
    const copy = lastCopy();
    const db = new Database(join(copy, "portfolio.db"), { readonly: true });
    const rows = db.prepare("SELECT stored_name, sha256, size FROM attachment WHERE deleted_at IS NULL").all() as {
      stored_name: string;
      sha256: string;
      size: number;
    }[];
    db.close();
    expect(rows).toHaveLength(2);
    for (const row of rows)
      expect(sha256(readFileSync(join(copy, "attachments", row.stored_name))), row.stored_name).toBe(row.sha256);
    expect(listFiles(join(copy, "attachments")).filter((f) => f.startsWith(".tmp"))).toEqual([]);
    expect(manifest(copy).counts).toMatchObject({ attachments: 2 });
    expect(manifest(copy).attachmentsBytes).toBe(PDF.length + PNG.length);
  });

  it("Critério 5 · Sem nenhum anexo, a cópia funciona e o manifest conta 0 e 0 bytes", async () => {
    await restart();
    const copy = lastCopy();
    expect(manifest(copy).counts).toMatchObject({ attachments: 0 });
    expect(manifest(copy).attachmentsBytes).toBe(0);
  });

  it("Critério 5 · No core: backupDatabase com attachmentsFrom copia os arquivos, pula .tmp/ e fecha a conta do manifest", async () => {
    const dir = join(root, "core");
    openPortfolio({ dataDir: dir, migration: "apply" }).close();
    const db = new Database(join(dir, "portfolio.db"));
    try {
      db.prepare(
        "INSERT INTO course (name, status, created_at, updated_at) VALUES ('C', 'in_progress', 'x', 'x')",
      ).run();
      const ins = db.prepare(
        "INSERT INTO attachment (course_id, stored_name, original_name, mime, size, sha256, created_at) VALUES (1, ?, 'a', ?, ?, ?, 'x')",
      );
      mkdirSync(join(dir, "attachments", ".tmp"), { recursive: true });
      writeFileSync(join(dir, "attachments", "a.jpg"), JPEG);
      writeFileSync(join(dir, "attachments", ".tmp", "x.part"), "lixo");
      ins.run("a.jpg", "image/jpeg", JPEG.length, sha256(JPEG));
      const made = await backupDatabase(db, join(root, "copias-core"), new Date(2026, 11, 12, 8, 0, 0), {
        attachmentsFrom: join(dir, "attachments"),
      });
      expect(listFiles(join(made.path, "attachments"))).toEqual(["a.jpg"]);
      expect(manifest(made.path).counts.attachments).toBe(1);
      expect(manifest(made.path).attachmentsBytes).toBe(JPEG.length);
    } finally {
      db.close();
    }
  });
});

describe("603a · Restaurar a cópia traz os anexos de volta", () => {
  it("Critério 5 · Depois de trocar e remover anexos, restaurar a cópia devolve os de antes (sha256) e tira os de depois", async () => {
    const { course, appraisal } = await seed();
    await restart(); // cópia com PDF no Curso e PNG na Avaliação
    const copy = lastCopy();
    // Depois da cópia: troca o do Curso, remove o da Avaliação e cria outro Curso com anexo.
    expect([200, 201]).toContain(
      (await put(`/api/courses/${course}/attachment`, JPEG, "image/jpeg", "Outro.jpg")).statusCode,
    );
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/appraisals/${appraisal}/attachment`,
          headers: { host: HOST, origin: ORIGIN, "content-type": "application/json" },
        })
      ).statusCode,
    ).toBe(204);
    const extra = (await json("POST", "/api/courses", { name: "Depois da cópia", status: "in_progress" })).json()
      .id as number;
    await put(`/api/courses/${extra}/attachment`, PNG, "image/png", "extra.png");
    await app.close();

    const result = await restoreBackup({ dataDir, backupDir, source: copy, now: new Date(clock.getTime() + HOUR) });
    expect(result.safetyBackup).toBeTruthy();
    clock = new Date(clock.getTime() + 2 * HOUR);
    app = await open();

    const opened = await get(`/api/courses/${course}/attachment`);
    expect(opened.statusCode).toBe(200);
    expect(sha256(opened.rawPayload)).toBe(sha256(PDF));
    const appraisalFile = await get(`/api/appraisals/${appraisal}/attachment`);
    expect(appraisalFile.statusCode).toBe(200);
    expect(sha256(appraisalFile.rawPayload)).toBe(sha256(PNG));
    expect((await get(`/api/courses/${extra}/attachment`)).statusCode).toBe(404);
    const courses = (await get("/api/courses")).json() as { id: number; attachment: { name: string } | null }[];
    expect(courses.find((c) => c.id === course)?.attachment?.name).toBe("Certificado.pdf");
    expect(courses.map((c) => c.id)).not.toContain(extra);
  });

  it("Critério 5 · O estado de antes da restauração fica numa cópia com os anexos dele (o que valia antes volta de lá)", async () => {
    const { course } = await seed();
    await restart();
    const copy = lastCopy();
    await put(`/api/courses/${course}/attachment`, JPEG, "image/jpeg", "Depois.jpg");
    await app.close();
    const { safetyBackup } = await restoreBackup({
      dataDir,
      backupDir,
      source: copy,
      now: new Date(clock.getTime() + HOUR),
    });
    const saved = join(backupDir, safetyBackup as string);
    const db = new Database(join(saved, "portfolio.db"), { readonly: true });
    const row = db.prepare("SELECT stored_name, sha256 FROM attachment WHERE original_name = 'Depois.jpg'").get() as {
      stored_name: string;
      sha256: string;
    };
    db.close();
    expect(sha256(readFileSync(join(saved, "attachments", row.stored_name)))).toBe(sha256(JPEG));
    clock = new Date(clock.getTime() + 2 * HOUR);
    app = await open();
  });

  it("Critério 5 · A cópia de um sistema sem anexos restaura e deixa os de agora de lado, sem quebrar a partida", async () => {
    await restart(); // cópia vazia
    const empty = lastCopy();
    const emptyCopyDir = join(root, "vazia");
    cpSync(empty, emptyCopyDir, { recursive: true });
    const { course } = await seed();
    await app.close();
    await restoreBackup({ dataDir, backupDir, source: emptyCopyDir, now: new Date(clock.getTime() + HOUR) });
    clock = new Date(clock.getTime() + 2 * HOUR);
    app = await open();
    expect((await get("/api/health")).statusCode).toBe(200);
    expect((await get(`/api/courses/${course}/attachment`)).statusCode).toBe(404);
  });
});
