// Ticket 601b · API: "competencies" em /api/deliveries, /api/courses e /api/feedbacks, "competencyId" em
// /api/pdi/actions e os 4 campos da Entrega (critérios 2, 3, 4, 5 e 10). Escrito ANTES do código.
// Dados só em pasta temporária (tmpdir = .tmp/ pelo vitest.config.ts).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";

const PORT = 3611;
const headers = { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}`, "content-type": "application/json" };
type App = Awaited<ReturnType<typeof buildApp>>;
type Json = Record<string, unknown> & { id: number };

let root: string;
let dataDir: string;
let app: App;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "portfolio-601b-http-"));
  dataDir = join(root, "data");
  app = await buildApp({ dataDir, port: PORT, backupDir: join(root, "backups") });
});
afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true });
});

const call = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, body?: unknown) =>
  app.inject({ method, url, headers, ...(body === undefined ? {} : { payload: JSON.stringify(body) }) });
async function ok(method: "POST" | "PUT", url: string, body: unknown, status: number): Promise<Json> {
  const res = await call(method, url, body);
  expect(res.statusCode, res.body).toBe(status);
  return res.json() as Json;
}
const python = () =>
  ok("POST", "/api/competencies", { name: "Python", type: "technical", currentLevel: 3, targetLevel: 4 }, 201);
const newDelivery = (extra: Record<string, unknown> = {}) =>
  ok("POST", "/api/deliveries", { date: "2026-12-01", title: "Fila de pagamentos", ...extra }, 201);
const detail = async (id: number) =>
  (await call("GET", `/api/competencies/${id}`)).json() as {
    evidences: { kind: string; id: number }[];
    actions: { id: number }[];
  };
const listed = async (url: string) => (await call("GET", url)).json() as Json[];
function rowCount(table: string): number {
  const db = new Database(join(dataDir, "portfolio.db"), { readonly: true });
  try {
    return (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
  } finally {
    db.close();
  }
}
const tables = () =>
  ["competency", "delivery_competency", "course_competency", "feedback_competency", "pdi_action_competency"].map(
    rowCount,
  );
const goal = () => ok("POST", "/api/pdi/goals", { term: "short", text: "Falar melhor" }, 201);
const actionsOf = async () => {
  const pdi = (await call("GET", "/api/pdi")).json() as { blocks: { goals?: { actions: Json[] }[] }[] };
  return pdi.blocks.flatMap((b) => b.goals ?? []).flatMap((g) => g.actions);
};

describe("601b · API · etiquetas da Entrega (critérios 2 e 3)", () => {
  it("Critério 2 · POST com ['python'] liga à Competência existente (201), sem duplicar, e vira evidência", async () => {
    const c = await python();
    const d = await newDelivery({ competencies: ["python"] });
    expect(d.competencies).toEqual(["Python"]);
    expect((await listed("/api/competencies")).filter((x) => String(x.name).toLowerCase() === "python")).toHaveLength(
      1,
    );
    expect((await detail(c.id)).evidences).toMatchObject([{ kind: "delivery", id: d.id }]);
    expect((await listed("/api/deliveries")).find((x) => x.id === d.id)?.competencies).toEqual(["Python"]);
  });

  it("Critério 3 · etiqueta nova cria Competência técnica sem nível", async () => {
    await newDelivery({ competencies: ["Go"] });
    expect(await listed("/api/competencies")).toMatchObject([
      { name: "Go", type: "technical", currentLevel: null, targetLevel: null },
    ]);
  });

  it("Ausente mantém, [] limpa e lista troca, pelo PUT", async () => {
    const d = await newDelivery({ competencies: ["Python"] });
    const base = { date: "2026-12-02", title: "Novo título" };
    expect((await ok("PUT", `/api/deliveries/${d.id}`, base, 200)).competencies).toEqual(["Python"]);
    expect(
      (await ok("PUT", `/api/deliveries/${d.id}`, { ...base, competencies: ["Rust", "Go"] }, 200)).competencies,
    ).toEqual(["Go", "Rust"]);
    expect((await ok("PUT", `/api/deliveries/${d.id}`, { ...base, competencies: [] }, 200)).competencies).toEqual([]);
  });

  it("Transação · título vazio com ['Rust'] dá 400 com fields.title e não grava nada", async () => {
    const before = tables();
    const res = await call("POST", "/api/deliveries", { date: "2026-12-01", title: "", competencies: ["Rust"] });
    expect(res.statusCode).toBe(400);
    expect(res.json().fields).toHaveProperty("title");
    expect(tables()).toEqual(before);
    expect(await listed("/api/deliveries")).toEqual([]);
  });

  it("Limites · 120 letras passam (nome igual ao da tela Competências); 121 letras e 21 nomes dão 400 em fields.competencies", async () => {
    const long = "a".repeat(120);
    expect((await newDelivery({ competencies: [long] })).competencies).toEqual([long]);
    const tooLong = await call("POST", "/api/deliveries", {
      date: "2026-12-01",
      title: "X",
      competencies: ["a".repeat(121)],
    });
    expect(tooLong.statusCode).toBe(400);
    expect(tooLong.json().fields).toHaveProperty("competencies");
    const many = Array.from({ length: 21 }, (_, i) => `E${i}`);
    expect(
      (await call("POST", "/api/deliveries", { date: "2026-12-01", title: "X", competencies: many })).statusCode,
    ).toBe(400);
    expect(
      (await call("POST", "/api/deliveries", { date: "2026-12-01", title: "X", competencies: "python" })).statusCode,
    ).toBe(400);
    expect(
      (await call("POST", "/api/deliveries", { date: "2026-12-01", title: "X", competencies: [42] })).statusCode,
    ).toBe(400);
  });
});

describe("601b · API · Curso e Feedback (critério 4)", () => {
  it("Curso e Feedback ligam e aparecem nas evidências, do mais recente ao mais antigo", async () => {
    const c = await python();
    const dl = await newDelivery({ date: "2026-12-01", competencies: ["Python"] });
    const fb = await ok(
      "POST",
      "/api/feedbacks",
      { date: "2026-12-20", said: "Bom código", type: "praise", competencies: ["python"] },
      201,
    );
    const cs = await ok(
      "POST",
      "/api/courses",
      { name: "Python avançado", status: "completed", completedOn: "2026-12-10", competencies: ["PYTHON"] },
      201,
    );
    expect(fb.competencies).toEqual(["Python"]);
    expect(cs.competencies).toEqual(["Python"]);
    expect((await detail(c.id)).evidences.map((e) => [e.kind, e.id])).toEqual([
      ["feedback", fb.id],
      ["course", cs.id],
      ["delivery", dl.id],
    ]);
    expect((await listed("/api/feedbacks")).find((x) => x.id === fb.id)?.competencies).toEqual(["Python"]);
    expect((await listed("/api/courses")).find((x) => x.id === cs.id)?.competencies).toEqual(["Python"]);
  });

  it("PUT de Curso e Feedback: ausente mantém, [] limpa", async () => {
    const fb = await ok(
      "POST",
      "/api/feedbacks",
      { date: "2026-12-20", said: "Falou bem", competencies: ["Comunicação"] },
      201,
    );
    expect(
      (await ok("PUT", `/api/feedbacks/${fb.id}`, { date: "2026-12-20", said: "Falou muito bem" }, 200)).competencies,
    ).toEqual(["Comunicação"]);
    expect(
      (
        await ok(
          "PUT",
          `/api/feedbacks/${fb.id}`,
          { date: "2026-12-20", said: "Falou muito bem", competencies: [] },
          200,
        )
      ).competencies,
    ).toEqual([]);
    const cs = await ok(
      "POST",
      "/api/courses",
      { name: "Kubernetes", status: "in_progress", competencies: ["Kubernetes"] },
      201,
    );
    expect(
      (await ok("PUT", `/api/courses/${cs.id}`, { name: "Kubernetes", status: "in_progress" }, 200)).competencies,
    ).toEqual(["Kubernetes"]);
    expect(
      (await ok("PUT", `/api/courses/${cs.id}`, { name: "Kubernetes", status: "in_progress", competencies: [] }, 200))
        .competencies,
    ).toEqual([]);
  });

  it("Transação · Curso sem nome e Feedback sem texto, com etiqueta nova, dão 400 e não gravam nada", async () => {
    const before = tables();
    expect(
      (await call("POST", "/api/courses", { name: "", status: "in_progress", competencies: ["Rust"] })).statusCode,
    ).toBe(400);
    expect(
      (await call("POST", "/api/feedbacks", { date: "2026-12-20", said: "", competencies: ["Rust"] })).statusCode,
    ).toBe(400);
    expect(tables()).toEqual(before);
  });
});

describe("601b · API · Lixeira das ligações", () => {
  it("Apagar a Competência tira a etiqueta; restaurar pela Lixeira traz de volta", async () => {
    const c = await python();
    const d = await newDelivery({ competencies: ["Python"] });
    expect((await call("DELETE", `/api/competencies/${c.id}`)).statusCode).toBe(204);
    expect((await listed("/api/deliveries")).find((x) => x.id === d.id)?.competencies).toEqual([]);
    expect((await call("POST", `/api/trash/competency/${c.id}/restore`)).statusCode).toBe(204);
    expect((await listed("/api/deliveries")).find((x) => x.id === d.id)?.competencies).toEqual(["Python"]);
  });

  it("Apagar a Entrega a tira das evidências; restaurar traz de volta", async () => {
    const c = await python();
    const d = await newDelivery({ competencies: ["Python"] });
    expect((await call("DELETE", `/api/deliveries/${d.id}`)).statusCode).toBe(204);
    expect((await detail(c.id)).evidences).toEqual([]);
    expect((await call("POST", `/api/trash/delivery/${d.id}/restore`)).statusCode).toBe(204);
    expect((await detail(c.id)).evidences).toMatchObject([{ kind: "delivery", id: d.id }]);
  });
});

describe("601b · API · Competência na Ação (critério 5)", () => {
  it("POST com competencyId liga; o PDI mostra competencyId e competencyName; a Competência lista a Ação", async () => {
    const c = await python();
    const g = await goal();
    const a = await ok(
      "POST",
      "/api/pdi/actions",
      { goalId: g.id, title: "Estudar", dueDate: "2027-01-30", competencyId: c.id },
      201,
    );
    expect(a).toMatchObject({ competencyId: c.id, competencyName: "Python" });
    expect((await actionsOf()).find((x) => x.id === a.id)).toMatchObject({
      competencyId: c.id,
      competencyName: "Python",
    });
    expect((await detail(c.id)).actions.map((x) => x.id)).toEqual([a.id]);
  });

  it("Ação sem Competência (ausente ou null) continua válida", async () => {
    const g = await goal();
    expect(
      await ok("POST", "/api/pdi/actions", { goalId: g.id, title: "A", dueDate: "2027-01-30" }, 201),
    ).toMatchObject({ competencyId: null });
    expect(
      await ok(
        "POST",
        "/api/pdi/actions",
        { goalId: g.id, title: "B", dueDate: "2027-01-30", competencyId: null },
        201,
      ),
    ).toMatchObject({ competencyId: null });
  });

  it("competencyId inexistente ou na Lixeira dá 400 em fields.competencyId e não cria a Ação", async () => {
    const c = await python();
    const g = await goal();
    await call("DELETE", `/api/competencies/${c.id}`);
    for (const bad of [9999, c.id, "1", 1.5]) {
      const res = await call("POST", "/api/pdi/actions", {
        goalId: g.id,
        title: "X",
        dueDate: "2027-01-30",
        competencyId: bad,
      });
      expect(res.statusCode, String(bad)).toBe(400);
      expect(res.json().fields).toHaveProperty("competencyId");
    }
    expect((await actionsOf()).map((x) => x.title)).not.toContain("X");
  });

  it("PUT: ausente mantém, outro id troca, null tira", async () => {
    const c1 = await python();
    const c2 = await ok("POST", "/api/competencies", { name: "Go", type: "technical" }, 201);
    const g = await goal();
    const a = await ok(
      "POST",
      "/api/pdi/actions",
      { goalId: g.id, title: "Estudar", dueDate: "2027-01-30", competencyId: c1.id },
      201,
    );
    expect((await ok("PUT", `/api/pdi/actions/${a.id}`, { title: "Estudar mais" }, 200)).competencyId).toBe(c1.id);
    expect(await ok("PUT", `/api/pdi/actions/${a.id}`, { competencyId: c2.id }, 200)).toMatchObject({
      competencyId: c2.id,
      competencyName: "Go",
    });
    expect(await ok("PUT", `/api/pdi/actions/${a.id}`, { competencyId: null }, 200)).toMatchObject({
      competencyId: null,
      competencyName: null,
    });
  });
});

describe("601b · API · campos da Entrega do Brief (critério 10)", () => {
  const FOUR = {
    whatWasDone: "Migrei a fila para o broker novo",
    valueDelivered: "Menos atraso nos pagamentos",
    challenges: "Mensagens duplicadas",
    howSolved: "Chave de idempotência",
  };

  it("POST e PUT gravam e devolvem os 4 campos; a lista traz; persistem ao reabrir o servidor", async () => {
    const d = await newDelivery(FOUR);
    expect(d).toMatchObject(FOUR);
    expect(
      await ok(
        "PUT",
        `/api/deliveries/${d.id}`,
        { date: "2026-12-01", title: "Fila", ...FOUR, howSolved: "Outra solução" },
        200,
      ),
    ).toMatchObject({ ...FOUR, howSolved: "Outra solução" });
    await app.close();
    app = await buildApp({ dataDir, port: PORT, backupDir: join(root, "backups") });
    expect((await listed("/api/deliveries")).find((x) => x.id === d.id)).toMatchObject({
      ...FOUR,
      howSolved: "Outra solução",
    });
  });

  it("Sem os campos ou em branco: null; PUT sem os campos mantém", async () => {
    expect(await newDelivery({ whatWasDone: "   " })).toMatchObject({
      whatWasDone: null,
      valueDelivered: null,
      challenges: null,
      howSolved: null,
    });
    const d = await newDelivery(FOUR);
    expect(await ok("PUT", `/api/deliveries/${d.id}`, { date: "2026-12-03", title: "Só o título" }, 200)).toMatchObject(
      FOUR,
    );
  });

  it("Mais de 5000 caracteres dá 400 no próprio campo", async () => {
    const res = await call("POST", "/api/deliveries", { date: "2026-12-01", title: "X", challenges: "x".repeat(5001) });
    expect(res.statusCode).toBe(400);
    expect(res.json().fields).toHaveProperty("challenges");
  });

  it("Entrega antiga, sem os campos e sem ligação, continua igual na lista", async () => {
    const db = new Database(join(dataDir, "portfolio.db"));
    db.prepare(
      "INSERT INTO delivery (date, title, created_at, updated_at) VALUES ('2026-01-05', 'Antiga', '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z')",
    ).run();
    db.close();
    expect((await listed("/api/deliveries")).find((x) => x.title === "Antiga")).toMatchObject({
      date: "2026-01-05",
      whatWasDone: null,
      valueDelivered: null,
      challenges: null,
      howSolved: null,
      competencies: [],
    });
  });
});
