// Ticket 603a · Anexos na costura HTTP (app.inject), escritos ANTES do código. Contrato: docs/specs/tests/603a.md e ADR 0009.
// PUT/GET/DELETE /api/courses/:id/attachment e /api/appraisals/:id/attachment (corpo cru, X-File-Name percent-encoded).
// Dados só em pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts); nunca o Docker, o volume ou backups/ reais.
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EXE_AS_PDF,
  HTML_AS_PDF,
  JPEG,
  listFiles,
  MB,
  PDF,
  PNG,
  pdfOfSize,
  SVG,
  sha256,
  WEBP,
} from "../testing/attachment-fixtures.ts";
import { buildApp } from "./app.ts";

const PORT = 3603;
const HOST = `localhost:${PORT}`;
const ORIGIN = `http://localhost:${PORT}`;
const DAY = 24 * 60 * 60 * 1000;
const TYPE_MESSAGE = "Esse tipo de arquivo não é aceito. Use PDF, PNG, JPEG ou WebP.";
type App = Awaited<ReturnType<typeof buildApp>>;
type Row = {
  id: number;
  course_id: number | null;
  appraisal_id: number | null;
  stored_name: string;
  original_name: string;
  mime: string;
  size: number;
  sha256: string;
  created_at: string;
  deleted_at: string | null;
};

let root: string;
let dataDir: string;
let backupDir: string;
let app: App;
let now = () => new Date();
const open = () => buildApp({ dataDir, port: PORT, backupDir, now });
const filesDir = () => join(dataDir, "attachments");

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-603a-http-"));
  dataDir = join(root, "data");
  backupDir = join(root, "backups");
  now = () => new Date();
  app = await open();
});
afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true });
});

const base = { host: HOST, origin: ORIGIN };
const send = (method: "POST" | "PUT" | "DELETE", url: string, payload: unknown = {}) =>
  app.inject({
    method,
    url,
    headers: { ...base, "content-type": "application/json" },
    payload: JSON.stringify(payload),
  });
const get = (url: string, headers = {}) => app.inject({ method: "GET", url, headers: { host: HOST, ...headers } });
const put = (url: string, bytes: Buffer, o: { type?: string; name?: string | null; origin?: string | null } = {}) =>
  app.inject({
    method: "PUT",
    url,
    headers: {
      host: HOST,
      ...(o.origin === null ? {} : { origin: o.origin ?? ORIGIN }),
      "content-type": o.type ?? "application/pdf",
      ...(o.name === null ? {} : { "x-file-name": encodeURIComponent(o.name ?? "Certificado.pdf") }),
    },
    payload: bytes,
  });

/** Lê o banco por outra conexão (o servidor está aberto). */
function rows(): Row[] {
  const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
  try {
    return db.prepare("SELECT * FROM attachment ORDER BY id").all() as Row[];
  } finally {
    db.close();
  }
}
const active = () => rows().filter((r) => r.deleted_at === null);
const disk = () => listFiles(filesDir());
const diskWithoutTmp = () => disk().filter((f) => !f.startsWith(".tmp/"));
/** Retrato do que uma recusa não pode mudar: linhas e pasta de anexos. */
const snapshot = () => ({ rows: rows(), disk: disk() });

const OWNERS = [
  {
    kind: "course",
    label: "Curso",
    list: "/api/courses",
    body: { name: "Kubernetes", status: "in_progress" },
    column: "course_id",
  },
  { kind: "appraisal", label: "Avaliação", list: "/api/appraisals", body: { cycle: "2026.2" }, column: "appraisal_id" },
] as const;

for (const owner of OWNERS) {
  describe(`603a · Anexo do ${owner.label}`, () => {
    const create = async () => {
      const res = await send("POST", owner.list, owner.body);
      expect(res.statusCode, res.body).toBe(201);
      return res.json().id as number;
    };
    const url = (id: number) => `${owner.list}/${id}/attachment`;
    const item = async (id: number) => {
      const res = await get(owner.list);
      return (res.json() as { id: number; attachment?: unknown }[]).find((i) => i.id === id);
    };

    it("Critério 1 · PDF, PNG, JPEG e WebP de verdade gravam; nome e tamanho aparecem; o GET devolve os mesmos bytes e o tipo da assinatura", async () => {
      const cases = [
        { bytes: PDF, mime: "application/pdf", ext: "pdf", name: "Certificado.pdf" },
        { bytes: PNG, mime: "image/png", ext: "png", name: "Foto.png" },
        { bytes: JPEG, mime: "image/jpeg", ext: "jpg", name: "Scan.jpg" },
        { bytes: WEBP, mime: "image/webp", ext: "webp", name: "Doc.webp" },
      ];
      for (const c of cases) {
        const id = await create();
        const res = await put(url(id), c.bytes, { type: c.mime, name: c.name });
        expect([200, 201], res.body).toContain(res.statusCode);
        expect(await item(id)).toMatchObject({ attachment: { name: c.name, mime: c.mime, size: c.bytes.length } });
        const opened = await get(url(id));
        expect(opened.statusCode).toBe(200);
        expect(opened.headers["content-type"]).toBe(c.mime);
        expect(sha256(opened.rawPayload)).toBe(sha256(c.bytes));
        const row = active().find((r) => r[owner.column] === id);
        expect(row).toMatchObject({
          mime: c.mime,
          size: c.bytes.length,
          sha256: sha256(c.bytes),
          original_name: c.name,
        });
        expect(row?.stored_name).toMatch(new RegExp(`^[0-9a-f-]{36}\\.${c.ext}$`));
        expect(disk()).toContain(row?.stored_name);
      }
    });

    it("Critério 7 · O Content-Type enviado é ignorado: bytes de PNG com 'application/pdf' abrem como image/png", async () => {
      const id = await create();
      const res = await put(url(id), PNG, { type: "application/pdf", name: "Certificado.pdf" });
      expect([200, 201]).toContain(res.statusCode);
      expect((await get(url(id))).headers["content-type"]).toBe("image/png");
    });

    it("Critério 2 · .exe renomeado para .pdf, HTML com Content-Type de PDF e SVG são recusados e não deixam linha nem arquivo", async () => {
      const id = await create();
      const before = snapshot();
      for (const [bytes, type, name] of [
        [EXE_AS_PDF, "application/pdf", "virus.pdf"],
        [HTML_AS_PDF, "application/pdf", "pagina.pdf"],
        [SVG, "image/png", "desenho.png"],
        [Buffer.alloc(0), "application/pdf", "vazio.pdf"],
        [Buffer.from("texto qualquer"), "application/pdf", "nota.pdf"],
      ] as const) {
        const res = await put(url(id), bytes, { type, name });
        expect(res.statusCode, name).toBe(400);
        expect(res.json().message, name).toBe(TYPE_MESSAGE);
      }
      expect(snapshot()).toEqual(before);
      expect(await item(id)).toMatchObject({ attachment: null });
    });

    it("Critério 2 · Content-Type fora dos 4 tipos (HTML, SVG, octet-stream) não passa pela exceção do JSON: 415 e nada gravado", async () => {
      const id = await create();
      const before = snapshot();
      for (const type of ["text/html", "image/svg+xml", "application/octet-stream", "text/plain"]) {
        const res = await put(url(id), PDF, { type });
        expect([400, 415], type).toContain(res.statusCode);
      }
      expect(snapshot()).toEqual(before);
    });

    it("Critério 2 · 20 MB exatos passam; 20 MB + 1 byte dá 413 ou 400 com a frase do Designer e a pasta continua igual", async () => {
      const id = await create();
      const ok = await put(url(id), pdfOfSize(20 * MB));
      expect([200, 201], ok.body).toContain(ok.statusCode);
      expect(active()).toHaveLength(1);
      const before = snapshot();
      const big = await put(url(id), pdfOfSize(20 * MB + 1));
      expect([400, 413]).toContain(big.statusCode);
      expect(big.json().message).toMatch(/O arquivo tem \d+(,\d+)? MB\. O limite é 20 MB\./);
      expect(snapshot()).toEqual(before);
      expect((await item(id)) as { attachment: { size: number } }).toMatchObject({ attachment: { size: 20 * MB } });
    });

    it("Critério 7 · X-File-Name '../../etc/passwd' grava com nome UUID dentro de attachments/; o nome mostrado vem limpo", async () => {
      const id = await create();
      const res = await put(url(id), PDF, { name: "../../etc/passwd" });
      expect([200, 201]).toContain(res.statusCode);
      const row = active()[0] as Row;
      expect(row.stored_name).toMatch(/^[0-9a-f-]{36}\.pdf$/);
      expect(diskWithoutTmp()).toEqual([row.stored_name]);
      expect(listFiles(root).filter((f) => f.includes("passwd"))).toEqual([]);
      for (const shown of [row.original_name, ((await item(id)) as { attachment: { name: string } }).attachment.name]) {
        expect(shown).not.toMatch(/[\\/]|\.\./);
        expect(shown.length).toBeGreaterThan(0);
      }
      const disposition = (await get(url(id))).headers["content-disposition"] as string;
      expect(disposition).toMatch(/^inline; filename\*=UTF-8''/);
      expect(decodeURIComponent(disposition.replace(/^inline; filename\*=UTF-8''/, ""))).toBe(row.original_name);
    });

    it("Critério 7 · Nome com controle e CR/LF é limpo, com mais de 200 letras é cortado, e acentos e espaços ficam", async () => {
      const id = await create();
      await put(url(id), PDF, { name: `a\u0000b\r\nc\u0007d.pdf` });
      let row = active()[0] as Row;
      expect([...row.original_name].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)).toBe(false);
      expect(row.original_name).toContain("abc");
      const id2 = await create();
      await put(url(id2), PDF, { name: `${"x".repeat(300)}.pdf` });
      row = active().find((r) => r[owner.column] === id2) as Row;
      expect(row.original_name.length).toBeLessThanOrEqual(200);
      const id3 = await create();
      await put(url(id3), PDF, { name: "Certificado de conclusão ação.pdf" });
      expect((await item(id3)) as { attachment: { name: string } }).toMatchObject({
        attachment: { name: "Certificado de conclusão ação.pdf" },
      });
    });

    it("Critério 7 · Cabeçalhos do GET: inline, nosniff, no-store, same-origin e a CSP do ADR 0009, sem sandbox", async () => {
      const id = await create();
      await put(url(id), PDF);
      const res = await get(url(id));
      expect(res.statusCode).toBe(200);
      expect(res.headers["content-type"]).toBe("application/pdf");
      expect(res.headers["content-disposition"]).toMatch(/^inline; filename\*=UTF-8''/);
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["cache-control"]).toBe("no-store");
      expect(res.headers["cross-origin-resource-policy"]).toBe("same-origin");
      expect(res.headers["content-security-policy"]).toBe(
        "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      );
      expect(String(res.headers["content-security-policy"])).not.toMatch(/sandbox/);
    });

    it("Critério 7 · Sem Origin (ou de outro site) o PUT e o DELETE dão 403 e nada é gravado; Host estranho no GET também", async () => {
      const id = await create();
      await put(url(id), PDF);
      const before = snapshot();
      expect((await put(url(id), PNG, { origin: null })).statusCode).toBe(403);
      expect((await put(url(id), PNG, { origin: "http://evil.example" })).statusCode).toBe(403);
      const del = await app.inject({
        method: "DELETE",
        url: url(id),
        headers: { host: HOST, origin: "http://evil.example", "content-type": "application/json" },
      });
      expect(del.statusCode).toBe(403);
      expect((await app.inject({ method: "GET", url: url(id), headers: { host: "evil.example" } })).statusCode).toBe(
        403,
      );
      expect(snapshot()).toEqual(before);
    });

    it("Cuidado · A exceção é só dessas rotas: o resto continua exigindo JSON e limitado a 64 KB", async () => {
      const id = await create();
      const wrongType = await app.inject({
        method: "PUT",
        url: `${owner.list}/${id}`,
        headers: { ...base, "content-type": "application/pdf" },
        payload: PDF,
      });
      expect(wrongType.statusCode).toBe(415);
      const huge = await app.inject({
        method: "POST",
        url: "/api/deliveries",
        headers: { ...base, "content-type": "application/json" },
        payload: JSON.stringify({ date: "2026-12-01", title: "x".repeat(70 * 1024) }),
      });
      expect(huge.statusCode).toBe(413);
    });

    it("Critério 3 · Trocar: o novo vale ao recarregar, o antigo fica com deleted_at e o item continua", async () => {
      const id = await create();
      await put(url(id), PDF, { name: "antigo.pdf" });
      const oldRow = active()[0] as Row;
      const res = await put(url(id), PNG, { type: "image/png", name: "novo.png" });
      expect([200, 201]).toContain(res.statusCode);
      expect(active()).toHaveLength(1);
      expect(active()[0]).toMatchObject({ original_name: "novo.png", sha256: sha256(PNG) });
      expect(rows().find((r) => r.id === oldRow.id)?.deleted_at).not.toBeNull();
      expect(disk()).toContain(oldRow.stored_name); // fica até a limpeza de 30 dias
      expect(sha256((await get(url(id))).rawPayload)).toBe(sha256(PNG));
      await app.close();
      app = await open();
      expect(await item(id)).toMatchObject({ attachment: { name: "novo.png", mime: "image/png" } });
      expect(sha256((await get(url(id))).rawPayload)).toBe(sha256(PNG));
    });

    it("Critério 3 · Remover: 204, o GET dá 404, o item continua sem anexo e a linha antiga ganha deleted_at (sem ir à Lixeira)", async () => {
      const id = await create();
      await put(url(id), PDF);
      const del = await app.inject({
        method: "DELETE",
        url: url(id),
        headers: { ...base, "content-type": "application/json" },
      });
      expect(del.statusCode).toBe(204);
      expect((await get(url(id))).statusCode).toBe(404);
      expect(await item(id)).toMatchObject({ attachment: null });
      expect(active()).toHaveLength(0);
      expect(rows()).toHaveLength(1);
      const trash = (await get("/api/trash")).json() as { kind: string }[];
      expect(trash.map((t) => t.kind)).not.toContain("attachment");
      await app.close();
      app = await open();
      expect(await item(id)).toMatchObject({ attachment: null });
    });

    it("Cuidado · Sem anexo o GET dá 404; item que não existe dá 404 nas três rotas", async () => {
      const id = await create();
      expect((await get(url(id))).statusCode).toBe(404);
      const before = snapshot();
      expect((await put(url(99999), PDF)).statusCode).toBe(404);
      expect((await get(url(99999))).statusCode).toBe(404);
      expect(
        (
          await app.inject({
            method: "DELETE",
            url: url(99999),
            headers: { ...base, "content-type": "application/json" },
          })
        ).statusCode,
      ).toBe(404);
      expect(snapshot()).toEqual(before);
    });

    it("Critério 4 · Apagar o item guarda o anexo (GET 404, linha e arquivo ficam) e restaurar o devolve igual (sha256)", async () => {
      const id = await create();
      await put(url(id), JPEG, { type: "image/jpeg", name: "scan.jpg" });
      const before = snapshot();
      expect((await send("DELETE", `${owner.list}/${id}`)).statusCode).toBe(204);
      expect((await get(url(id))).statusCode).toBe(404);
      expect((await put(url(id), PDF)).statusCode).toBe(404);
      expect(
        (await app.inject({ method: "DELETE", url: url(id), headers: { ...base, "content-type": "application/json" } }))
          .statusCode,
      ).toBe(404);
      expect(snapshot()).toEqual(before);
      expect((await send("POST", `/api/trash/${owner.kind}/${id}/restore`)).statusCode).toBe(204);
      const opened = await get(url(id));
      expect(opened.statusCode).toBe(200);
      expect(sha256(opened.rawPayload)).toBe(sha256(JPEG));
      expect(await item(id)).toMatchObject({ attachment: { name: "scan.jpg" } });
    });

    it("Critério 4 · Apagar de vez (Lixeira +31 dias): a linha sai (CASCADE) e o arquivo some na limpeza da partida", async () => {
      const id = await create();
      await put(url(id), PDF);
      const stored = (active()[0] as Row).stored_name;
      await send("DELETE", `${owner.list}/${id}`);
      await app.close();
      now = () => new Date(Date.now() + 31 * DAY);
      app = await open();
      expect(rows()).toEqual([]);
      expect(disk()).not.toContain(stored);
    });

    it("Cuidado · Trocar e passar 31 dias: a linha e o arquivo do antigo somem, o novo fica", async () => {
      const id = await create();
      await put(url(id), PDF, { name: "antigo.pdf" });
      const oldRow = active()[0] as Row;
      await put(url(id), PNG, { type: "image/png", name: "novo.png" });
      const newRow = active()[0] as Row;
      await app.close();
      app = await open(); // 1 dia depois ainda não
      expect(rows().map((r) => r.id)).toContain(oldRow.id);
      await app.close();
      now = () => new Date(Date.now() + 31 * DAY);
      app = await open();
      expect(rows().map((r) => r.id)).toEqual([newRow.id]);
      expect(diskWithoutTmp()).toEqual([newRow.stored_name]);
      expect(sha256((await get(url(id))).rawPayload)).toBe(sha256(PNG));
    });

    it("Cuidado · Se a linha falhar ao gravar, o arquivo novo é apagado e o anexo anterior continua valendo", async () => {
      const id = await create();
      await put(url(id), PDF, { name: "bom.pdf" });
      const before = snapshot();
      const db = new Database(join(dataDir, "portfolio.db"));
      try {
        db.exec(
          "CREATE TRIGGER falha_603 BEFORE INSERT ON attachment BEGIN SELECT RAISE(ABORT, 'falha injetada'); END",
        );
      } finally {
        db.close();
      }
      const res = await put(url(id), PNG, { type: "image/png", name: "ruim.png" });
      expect(res.statusCode).toBeGreaterThanOrEqual(500);
      expect(rows()).toEqual(before.rows);
      expect(diskWithoutTmp()).toEqual(before.disk.filter((f) => !f.startsWith(".tmp/")));
      expect(disk().filter((f) => f.startsWith(".tmp/"))).toEqual([]);
      expect(sha256((await get(url(id))).rawPayload)).toBe(sha256(PDF));
    });

    it("Cuidado · A IA e a lista veem só nome, tipo e tamanho: nada de nome guardado, sha256 ou conteúdo", async () => {
      const id = await create();
      await put(url(id), PDF, { name: "Certificado.pdf" });
      expect((await item(id)) as { attachment: unknown }).toMatchObject({
        attachment: { name: "Certificado.pdf", mime: "application/pdf", size: PDF.length },
      });
      const attachment = ((await item(id)) as { attachment: Record<string, unknown> }).attachment;
      expect(Object.keys(attachment).sort()).toEqual(["mime", "name", "size"]);
      expect(JSON.stringify((await get(owner.list)).json())).not.toContain((active()[0] as Row).stored_name);
    });
  });
}

describe("603a · Limpeza de arquivos soltos na partida", () => {
  const restart = async () => {
    await app.close();
    app = await open();
  };

  it("Arquivo solto com mais de 1 hora some; o recém-criado fica; o que tem linha fica, mesmo velho; .tmp/ é esvaziada", async () => {
    const course = (await send("POST", "/api/courses", { name: "C", status: "in_progress" })).json().id as number;
    await put(`/api/courses/${course}/attachment`, PDF);
    const kept = (active()[0] as Row).stored_name;
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(join(filesDir(), kept), twoHoursAgo, twoHoursAgo);
    mkdirSync(join(filesDir(), ".tmp"), { recursive: true });
    writeFileSync(join(filesDir(), ".tmp", "meio-do-envio.part"), "pela metade");
    writeFileSync(join(filesDir(), "00000000-0000-4000-8000-000000000001.pdf"), "solto antigo");
    utimesSync(join(filesDir(), "00000000-0000-4000-8000-000000000001.pdf"), twoHoursAgo, twoHoursAgo);
    writeFileSync(join(filesDir(), "00000000-0000-4000-8000-000000000002.pdf"), "solto recente");
    await restart();
    expect(diskWithoutTmp().sort()).toEqual(["00000000-0000-4000-8000-000000000002.pdf", kept].sort());
    expect(disk().filter((f) => f.startsWith(".tmp/"))).toEqual([]);
    expect((await get(`/api/courses/${course}/attachment`)).statusCode).toBe(200);
  });

  it("603b · Sem cópia da partida que deu certo, nenhum arquivo solto sai", async () => {
    mkdirSync(filesDir(), { recursive: true });
    const loose = "00000000-0000-4000-8000-000000000003.pdf";
    writeFileSync(join(filesDir(), loose), "solto antigo");
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(join(filesDir(), loose), twoHoursAgo, twoHoursAgo);
    rmSync(backupDir, { recursive: true, force: true });
    writeFileSync(backupDir, "não é pasta: a cópia falha");
    await restart();
    expect(diskWithoutTmp()).toContain(loose);
  });

  it("603b · Arquivo do anexo sumiu da pasta: Abrir devolve 404, não 500", async () => {
    const course = (await send("POST", "/api/courses", { name: "C", status: "in_progress" })).json().id as number;
    await put(`/api/courses/${course}/attachment`, PDF);
    rmSync(join(filesDir(), (active()[0] as Row).stored_name));
    const res = await get(`/api/courses/${course}/attachment`);
    expect(res.statusCode).toBe(404);
    expect(res.json().message).toBe("Não foi possível abrir o arquivo.");
  });

  it("A limpeza não derruba o sistema: com a pasta de anexos vazia ou ausente, a partida funciona", async () => {
    rmSync(filesDir(), { recursive: true, force: true });
    await restart();
    expect((await get("/api/health")).statusCode).toBe(200);
  });
});
