// Ensaio de atualização no Docker (ticket 201, R7; usado também pelo 204 e, com o PDI de vários Objetivos, pelo 302).
// Uso: npm run rehearse:docker -- --from <ref> --to <ref>     (ou --cleanup-only)
// Só cria e apaga recursos com o prefixo fixo m2-ensaio. Nunca usa o compose, nunca monta pasta do Windows
// (as cópias ficam dentro do volume) e só lê a pasta de cópias do projeto para a foto de antes e de depois.
// Sai com código 0 só se tudo passou. Relatório em .tmp/m2-ensaio/report.md.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

const PREFIX = "m2-ensaio";
const ROOT = join(import.meta.dirname, "..");
const CONTAINER = `${PREFIX}-app`;
const VOLUME = `${PREFIX}-data`;
const IMAGE_FROM = `${PREFIX}-from`;
const IMAGE_TO = `${PREFIX}-to`;
const WT_FROM = join(ROOT, ".tmp", "wt", `${PREFIX}-from`);
const WT_TO = join(ROOT, ".tmp", "wt", `${PREFIX}-to`);
const PORT = 3399;
/** Só na interface local da máquina, nunca na rede. */
const PUBLISH = "127.0.0.1:3399:3000";
const BASE = `http://localhost:${PORT}`;
const OUT_DIR = join(ROOT, ".tmp", PREFIX);
const LOG = join(OUT_DIR, "log.txt");
const REPORT = join(OUT_DIR, "report.md");
/** Pasta das cópias reais do projeto: só listada (nome, tamanho, data), nunca escrita. */
const PROJECT_COPIES = join(ROOT, "backups");
/** Pasta das cópias dentro do volume (BACKUP_DIR do container). */
const COPIES_IN_VOLUME = "/data/backups";

/** Tipos novos da versão "to": a rota responde e aceita 1 item; o contador é número. 202 e 203 somam uma linha. */
const NEW_KINDS = [
  { plural: "feedbacks", counter: "feedbacks", sample: { date: "2026-12-01", said: "Ensaio: Feedback de teste" } },
  {
    plural: "courses",
    counter: "coursesCompleted",
    sample: { name: "Ensaio: Curso de teste", status: "completed", completedOn: "2026-12-01" },
  },
  // Ticket 203: Resultado fora do Painel (sem contador); o ensaio o liga a uma Entrega criada antes (R8).
  {
    plural: "outcomes",
    counter: null,
    sample: { date: "2026-12-01", description: "Ensaio: Resultado de teste" },
    linkDelivery: true,
  },
] as const;

/** Recusa qualquer nome fora do prefixo: o ensaio nunca mexe em outro recurso. */
function owned(name: string): string {
  if (!name.startsWith(PREFIX)) throw new Error(`Recusado: "${name}" não começa com ${PREFIX}.`);
  return name;
}

const log = (text: string) => appendFileSync(LOG, `${text}\n`);

/** Roda um comando sem shell. Falha lança erro, a menos que allowFail. */
function sh(cmd: "docker" | "git", ...args: string[]) {
  return run(false, cmd, ...args);
}
function shTry(cmd: "docker" | "git", ...args: string[]) {
  return run(true, cmd, ...args);
}
function run(allowFail: boolean, cmd: string, ...args: string[]) {
  log(`$ ${cmd} ${args.join(" ")}`);
  const result = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const out = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  if (out.trim()) log(out.trimEnd());
  if (!allowFail && (result.error || result.status !== 0)) {
    throw new Error(`${cmd} ${args[0]} falhou (código ${result.status}): ${(result.stderr || "").trim().slice(0, 500)}`);
  }
  return { ok: !result.error && result.status === 0, stdout: result.stdout ?? "" };
}

const lines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

/** Cada arquivo dentro da pasta de cópias, com caminho relativo, tamanho e data (A-01: a pasta sozinha mede 0). */
function filesIn(dir: string, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) return filesIn(full, rel);
      const s = statSync(full);
      return [`${rel} ${s.size} ${s.mtime.toISOString()}`];
    });
}

/** Foto do Docker e da pasta de cópias do projeto: nada de antes pode sumir ou mudar, ou o ensaio falha. */
function snapshot() {
  const copies = existsSync(PROJECT_COPIES) ? filesIn(PROJECT_COPIES) : ["(sem pasta)"];
  return {
    containers: lines(sh("docker", "ps", "-a", "--format", "{{.Names}} {{.ID}}").stdout).sort(),
    volumes: lines(sh("docker", "volume", "ls", "--format", "{{.Name}}").stdout).sort(),
    images: lines(sh("docker", "images", "--format", "{{.Repository}}:{{.Tag}} {{.ID}}").stdout).sort(),
    copies,
  };
}
type Snapshot = ReturnType<typeof snapshot>;

/**
 * O que a foto de antes tinha e a de depois não tem (sumiu ou mudou). Recursos novos de fora do ensaio, como a
 * imagem base baixada no build, não reprovam; os do ensaio são pegos por leftovers(). A pasta de cópias é exata.
 */
function lost(before: Snapshot, after: Snapshot): string[] {
  const out: string[] = [];
  for (const key of ["containers", "volumes", "images", "copies"] as const) {
    const now = new Set(after[key]);
    for (const line of before[key]) if (!now.has(line)) out.push(`${key}: sumiu ou mudou ${line}`);
  }
  const was = new Set(before.copies);
  for (const line of after.copies) if (!was.has(line)) out.push(`copies: apareceu ${line}`);
  return out;
}

/** Recursos do ensaio que existem agora (por prefixo). */
function leftovers(): string[] {
  const snap = snapshot();
  const found = [
    ...snap.containers.map((l) => l.split(" ")[0] ?? ""),
    ...snap.volumes,
    ...snap.images.map((l) => (l.split(" ")[0] ?? "").split(":")[0] ?? ""),
  ].filter((name) => name.startsWith(PREFIX));
  for (const wt of [WT_FROM, WT_TO]) if (existsSync(wt)) found.push(wt);
  return found;
}

function portFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
  });
}

/** Limpeza: só recursos com o prefixo. Roda no finally, mesmo com erro. */
function cleanup() {
  shTry("docker", "rm", "-f", owned(CONTAINER));
  shTry("docker", "volume", "rm", "-f", owned(VOLUME));
  shTry("docker", "image", "rm", "-f", owned(IMAGE_FROM), owned(IMAGE_TO));
  for (const wt of [WT_FROM, WT_TO]) {
    owned(wt.split(/[\\/]/).pop() ?? "");
    if (existsSync(wt)) shTry("git", "worktree", "remove", "--force", wt);
  }
  shTry("git", "worktree", "prune");
}

async function waitHealthy(timeoutMs = 60_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`O sistema não respondeu em ${BASE} em ${timeoutMs / 1000} s.`);
}

async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: method === "GET" ? {} : { origin: BASE, "content-type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

async function expectStatus(method: string, path: string, status: number, body?: unknown) {
  const res = await api(method, path, body);
  if (res.status !== status) throw new Error(`${method} ${path}: esperava ${status}, veio ${res.status}.`);
  return res.json;
}

function startContainer(image: string) {
  shTry("docker", "rm", "-f", owned(CONTAINER));
  sh(
    "docker",
    "run",
    "-d",
    "--name",
    owned(CONTAINER),
    "-p",
    PUBLISH,
    "-e",
    `APP_PORT=${PORT}`,
    "-e",
    "BACKUP_DIR=/data/backups",
    "-v",
    `${owned(VOLUME)}:/data`,
    owned(image),
  );
}

function build(image: string, dir: string) {
  sh("docker", "build", "--no-cache", "-t", owned(image), dir);
}

/** Versão do banco que o código "from" espera: o maior número de migração dele. */
function schemaVersionOf(dir: string): number {
  const files = readdirSync(join(dir, "src", "core", "migrations")).filter((n) => /^\d{4}-.+\.sql$/.test(n));
  return Math.max(0, ...files.map((n) => Number(n.slice(0, 4))));
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Ticket 302 (regra 11): o PDI passou de 1 objetivo por prazo para vários Objetivos, com a Ação debaixo de um.
type PdiActionRow = { id: number; title: string; dueDate: string | null; status: string; term?: string };
type OldPdi = { blocks: { term: string; goal: string | null; actions: PdiActionRow[] }[] };
type NewPdi = { blocks: { term: string; goals: { id: number; text: string; actions: PdiActionRow[] }[] }[] };
const NO_GOAL = "Sem objetivo definido";
const isOldPdi = (pdi: unknown): pdi is OldPdi =>
  !!pdi && Array.isArray((pdi as OldPdi).blocks) && (pdi as OldPdi).blocks.every((b) => "goal" in b && "actions" in b);
/** O que da Ação não pode mudar na troca de versão: id, título, prazo, situação e prazo do bloco. */
const actionKey = (a: PdiActionRow, term: string) => ({ id: a.id, title: a.title, dueDate: a.dueDate, status: a.status, term });
const byId = (a: { id: number }, b: { id: number }) => a.id - b.id;
const oldActions = (pdi: OldPdi) => pdi.blocks.flatMap((b) => b.actions.map((a) => actionKey(a, b.term))).sort(byId);
const newActions = (pdi: NewPdi) =>
  pdi.blocks.flatMap((b) => b.goals.flatMap((g) => g.actions.map((a) => actionKey(a, b.term)))).sort(byId);

/** Depois da 0006: cada objetivo antigo virou o 1º Objetivo do prazo; prazo só com Ações ganhou "Sem objetivo definido". */
function checkPdiMigrated(old: OldPdi, now: NewPdi): string[] {
  const problems: string[] = [];
  for (const before of old.blocks) {
    const after = now.blocks.find((b) => b.term === before.term);
    const first = after?.goals[0]?.text ?? null;
    const want = before.goal?.trim() ? before.goal.trim() : before.actions.length ? NO_GOAL : null;
    if (first !== want) problems.push(`prazo ${before.term}: 1º Objetivo "${first}", esperava "${want}"`);
  }
  if (!same(oldActions(old), newActions(now))) problems.push("as Ações mudaram (id, título, prazo, situação ou prazo)");
  return problems;
}

function parseArgs(argv: string[]) {
  const get = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  return { from: get("--from"), to: get("--to"), cleanupOnly: argv.includes("--cleanup-only") };
}

async function main(): Promise<number> {
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(LOG, "");
  const checks: string[] = [];
  const pass = (text: string) => checks.push(`- ok · ${text}`);
  const { from, to, cleanupOnly } = parseArgs(process.argv.slice(2));

  if (!shTry("docker", "info", "--format", "{{.ServerVersion}}").ok) {
    console.error("O Docker não está respondendo. Abra o Docker Desktop e tente de novo.");
    return 2;
  }
  if (cleanupOnly) {
    cleanup();
    const rest = leftovers();
    console.log(rest.length ? `Ainda sobrou: ${rest.join(", ")}` : `Nada com ${PREFIX} sobrou.`);
    return rest.length ? 1 : 0;
  }
  if (!from || !to) {
    console.error("Use: npm run rehearse:docker -- --from <ref> --to <ref>   (ou --cleanup-only)");
    return 2;
  }
  if (!(await portFree(PORT))) {
    console.error(`A porta ${PORT} está ocupada. Libere-a e tente de novo.`);
    return 2;
  }
  const existing = leftovers();
  if (existing.length) {
    console.error(`Já existe recurso do ensaio: ${existing.join(", ")}. Rode com --cleanup-only antes.`);
    return 2;
  }

  const before: Snapshot = snapshot();
  let error: unknown = null;
  try {
    // c) versão antiga, com dados gravados pela API
    sh("git", "worktree", "add", "--detach", WT_FROM, from);
    sh("git", "worktree", "add", "--detach", WT_TO, to);
    build(IMAGE_FROM, WT_FROM);
    sh("docker", "volume", "create", owned(VOLUME));
    startContainer(IMAGE_FROM);
    await waitHealthy();
    await expectStatus("POST", "/api/deliveries", 201, { date: "2026-03-10", title: "Ensaio: Entrega 1" });
    await expectStatus("POST", "/api/deliveries", 201, { date: "2026-07-01", title: "Ensaio: Entrega 2" });
    const gone = await expectStatus("POST", "/api/deliveries", 201, { date: "2026-08-15", title: "Ensaio: Lixeira" });
    await expectStatus("DELETE", `/api/deliveries/${gone.id}`, 204);
    await expectStatus("POST", "/api/pdi/actions", 201, {
      term: "short",
      title: "Ensaio: Ação do PDI",
      dueDate: "2026-12-31",
    });
    // 302: na versão antiga (1 objetivo por prazo), um objetivo no curto e uma Ação no médio, que fica sem objetivo.
    const oldPdiShape = isOldPdi(await expectStatus("GET", "/api/pdi", 200));
    if (oldPdiShape) {
      await expectStatus("PUT", "/api/pdi/goals/short", 200, { goal: "Ensaio: Objetivo antigo" });
      await expectStatus("POST", "/api/pdi/actions", 201, {
        term: "medium",
        title: "Ensaio: Ação sem objetivo",
        dueDate: "2027-03-31",
      });
    }
    const year = "2026";
    const read = async () => ({
      deliveries: await expectStatus("GET", "/api/deliveries", 200),
      pdi: await expectStatus("GET", "/api/pdi", 200),
      trash: await expectStatus("GET", "/api/trash", 200),
      deliveriesCounter: (await expectStatus("GET", `/api/dashboard?year=${year}`, 200)).counters.deliveries,
    });
    const old = await read();
    pass(
      `versão ${from} no ar com 2 Entregas, 1 na Lixeira e ${oldPdiShape ? "1 objetivo e 2 Ações" : "1 Ação"} do PDI`,
    );

    // d) versão nova no mesmo volume
    build(IMAGE_TO, WT_TO);
    startContainer(IMAGE_TO);
    await waitHealthy();
    const logs = sh("docker", "logs", owned(CONTAINER));
    const match = /Cópia feita antes de atualizar o banco: ([0-9_-]+)/.exec(logs.stdout);
    if (!match?.[1]) throw new Error('O log da versão nova não tem "Cópia feita antes de atualizar o banco".');
    pass(`log: Cópia feita antes de atualizar o banco (${match[1]})`);
    const manifest = JSON.parse(
      sh("docker", "exec", owned(CONTAINER), "cat", [COPIES_IN_VOLUME, match[1], "manifest.json"].join("/")).stdout,
    );
    const expected = schemaVersionOf(WT_FROM);
    if (manifest.schemaVersion !== expected)
      throw new Error(`manifest.json com schemaVersion ${manifest.schemaVersion}; esperava ${expected}.`);
    pass(`manifest.json da cópia com schemaVersion ${expected}`);
    const now = await read();
    // 302: se a versão nova já tem vários Objetivos e a antiga não, o PDI é conferido pela regra da 0006.
    const pdiMigrated = isOldPdi(old.pdi) && !isOldPdi(now.pdi);
    for (const key of Object.keys(old) as (keyof typeof old)[]) {
      if (key === "pdi" && pdiMigrated) continue;
      if (!same(old[key], now[key])) throw new Error(`Depois de atualizar, ${key} mudou.`);
    }
    if (pdiMigrated) {
      const problems = checkPdiMigrated(old.pdi as OldPdi, now.pdi as NewPdi);
      if (problems.length) throw new Error(`PDI depois da 0006: ${problems.join("; ")}.`);
      pass(
        "PDI: o objetivo antigo virou o 1º Objetivo do prazo, o prazo só com Ações ganhou \"Sem objetivo definido\" e as Ações ficaram iguais",
      );
    }
    pass(`Entregas, ${pdiMigrated ? "" : "PDI, "}Lixeira e contador de Entregas iguais aos de antes`);
    const madeHere = new Set<number>();
    const pdiMadeHere = new Set<number>();
    if (pdiMigrated) {
      const goal = await expectStatus("POST", "/api/pdi/goals", 201, { term: "long", text: "Ensaio: Objetivo novo" });
      const action = await expectStatus("POST", "/api/pdi/actions", 201, {
        goalId: goal.id,
        title: "Ensaio: Ação no Objetivo novo",
        dueDate: "2028-06-30",
      });
      pdiMadeHere.add(action.id);
      pass("versão nova: 1 Objetivo e 1 Ação nele criados pela API");
    }
    for (const kind of NEW_KINDS) {
      await expectStatus("GET", `/api/${kind.plural}`, 200);
      let sample: Record<string, unknown> = kind.sample;
      if ("linkDelivery" in kind) {
        const linked = await expectStatus("POST", "/api/deliveries", 201, {
          date: "2026-12-01",
          title: "Ensaio: Entrega do Resultado",
        });
        madeHere.add(linked.id);
        sample = { ...sample, deliveryIds: [linked.id] };
      }
      const created = await expectStatus("POST", `/api/${kind.plural}`, 201, sample);
      if ("linkDelivery" in kind && created.deliveries?.length !== 1)
        throw new Error("O Resultado do ensaio não ficou ligado à Entrega.");
      if (kind.counter === null) {
        pass(`/api/${kind.plural} responde e aceita 1 item ligado a uma Entrega`);
        continue;
      }
      const counters = (await expectStatus("GET", `/api/dashboard?year=${year}`, 200)).counters;
      if (typeof counters[kind.counter] !== "number") throw new Error(`O contador ${kind.counter} não é número.`);
      pass(`/api/${kind.plural} responde, aceita 1 item e counters.${kind.counter} é número`);
    }

    // e) caminho de volta: a imagem antiga abre o banco já migrado
    startContainer(IMAGE_FROM);
    await waitHealthy();
    // As Entregas criadas pelo ensaio no passo d ficam de fora; todas as de antes têm de estar iguais.
    const back = (await expectStatus("GET", "/api/deliveries", 200)) as { id: number }[];
    if (!same(back.filter((d) => !madeHere.has(d.id)), old.deliveries) || back.length !== old.deliveries.length + madeHere.size)
      throw new Error("No caminho de volta, as Entregas mudaram.");
    pass("caminho de volta: a versão antiga abre o banco migrado e as Entregas estão iguais");
    if (pdiMigrated) {
      // 302: a imagem antiga lê o PDI migrado (200) e as Ações de antes estão iguais; a criada no passo d fica de fora.
      const pdiBack = await expectStatus("GET", "/api/pdi", 200);
      if (!isOldPdi(pdiBack)) throw new Error("No caminho de volta, o PDI não veio no formato da versão antiga.");
      const backActions = oldActions(pdiBack).filter((a) => !pdiMadeHere.has(a.id));
      if (!same(backActions, oldActions(old.pdi as OldPdi))) throw new Error("No caminho de volta, as Ações do PDI mudaram.");
      pass("caminho de volta: GET /api/pdi da versão antiga dá 200 com as mesmas Ações");
    }
  } catch (err) {
    error = err;
  } finally {
    // f) limpeza sempre, e foto de novo
    cleanup();
  }

  const after = snapshot();
  const rest = leftovers();
  const changes = lost(before, after);
  const snapshotOk = changes.length === 0;
  if (snapshotOk) pass("foto: nada de antes sumiu ou mudou no Docker, e a pasta de cópias está igual arquivo por arquivo");
  if (!rest.length) pass(`nada com ${PREFIX} sobrou`);
  const ok = !error && snapshotOk && !rest.length;

  // g) relatório
  const report = [
    `# Ensaio Docker · ${new Date().toISOString()}`,
    `De \`${from}\` para \`${to}\` · resultado: **${ok ? "PASSOU" : "FALHOU"}**`,
    "",
    ...checks,
    ...(error ? [`- FALHA · ${error instanceof Error ? error.message : String(error)}`] : []),
    ...(snapshotOk ? [] : ["- FALHA · a foto de depois perdeu ou mudou itens da de antes:", ...changes.map((c) => `  - ${c}`)]),
    ...(rest.length ? [`- FALHA · sobrou: ${rest.join(", ")}`] : []),
    "",
    "## Foto antes",
    "```json",
    JSON.stringify(before, null, 2),
    "```",
    "## Foto depois",
    "```json",
    JSON.stringify(after, null, 2),
    "```",
  ].join("\n");
  writeFileSync(REPORT, `${report}\n`);
  console.log(`${ok ? "PASSOU" : "FALHOU"} · relatório em ${REPORT}`);
  return ok ? 0 : 1;
}

process.exitCode = await main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  return 1;
});
