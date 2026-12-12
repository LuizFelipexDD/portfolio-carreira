import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import fastifyStatic from "@fastify/static";
import Fastify, {
  type FastifyBaseLogger,
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
} from "fastify";
import {
  ATTACHMENT_MESSAGES,
  ATTACHMENT_MIMES,
  isConflictError,
  isValidationError,
  openPortfolioForServer,
  type Portfolio,
  parseYear,
} from "../core/index.ts";
import { ATTACHMENT_ROUTE, registerAttachmentRoutes } from "./attachments.ts";
import { registerPdiRoutes } from "./pdi.ts";
import { registerRecordRoutes } from "./records.ts";
import { registerTrashRoutes } from "./trash.ts";

const DEFAULT_WEB_DIR = fileURLToPath(new URL("../../dist/web/", import.meta.url));
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export type AppOptions = {
  dataDir: string;
  /** Porta que o navegador usa (APP_PORT). É a base das checagens de Host e Origin (ADR 0005). */
  port: number;
  webDir?: string;
  /** true/false ou as opções do logger do Fastify (o teste passa { level, stream }). */
  logger?: FastifyServerOptions["logger"];
  /** Pasta dos backups (BACKUP_DIR). Com ela, a partida faz um backup (ADR 0003). Sem ela, não. */
  backupDir?: string;
  /** Relógio do backup da partida. Padrão: agora. */
  now?: () => Date;
  /** Fuso do "ano atual" do Painel. Padrão: TZ do processo. */
  timeZone?: string;
};

/** Ano atual no fuso escolhido (Decisão 5 da spec M0). */
export function currentYear(timeZone?: string): number {
  try {
    return Number(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric" }).format(new Date()));
  } catch {
    return new Date().getFullYear();
  }
}

function forbidden(reply: FastifyReply) {
  return reply.code(403).send({ code: "forbidden", message: "Pedido recusado: origem desconhecida." });
}

/** Apaga de vez o que passou de 30 dias na Lixeira. Uma falha aqui não impede o sistema de ligar. */
function purgeTrash(portfolio: Portfolio, now: Date, log: FastifyBaseLogger) {
  try {
    const removed = portfolio.trash.purge(now);
    if (removed > 0) log.info(`Lixeira: ${removed} item(ns) com mais de 30 dias saíram de vez.`);
  } catch (error) {
    log.warn(`Não consegui esvaziar a Lixeira: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** 603a: arquivos soltos e .tmp/ dos anexos saem na partida. Uma falha só avisa no log. */
function cleanAttachments(portfolio: Portfolio, now: Date, log: FastifyBaseLogger) {
  try {
    const removed = portfolio.attachments.cleanOrphans(now);
    if (removed > 0) log.info(`Anexos: ${removed} arquivo(s) solto(s) saíram.`);
  } catch (error) {
    log.warn(`Não consegui limpar os anexos soltos: ${error instanceof Error ? error.message : String(error)}`);
  }
}

const isAttachmentUpload = (request: FastifyRequest, type: string) =>
  request.method === "PUT" &&
  ATTACHMENT_ROUTE.test(request.url) &&
  (ATTACHMENT_MIMES as readonly string[]).includes(type.split(";")[0]?.trim().toLowerCase() ?? "");

/** Monta o servidor sem chamar listen (o teste usa app.inject). */
export async function buildApp({
  dataDir,
  port,
  webDir = DEFAULT_WEB_DIR,
  logger = false,
  timeZone,
  backupDir,
  now = () => new Date(),
}: AppOptions) {
  const app = Fastify({ logger, bodyLimit: 64 * 1024 });
  // 601a: JSON vazio (DELETE e restaurar sem corpo) vale como "sem corpo"; o resto segue o parser padrão do Fastify,
  // que recusa __proto__ e constructor.
  const defaultJson = app.getDefaultJsonParser("error", "error");
  app.addContentTypeParser("application/json", { parseAs: "string" }, (request, body, done) => {
    if (String(body).trim() === "") return done(null, undefined);
    return defaultJson(request, String(body), done);
  });
  const zone = timeZone ?? process.env.TZ;

  // ADR 0007: com migração pendente num banco com dados, a cópia vem antes. Se ela falhar, não liga.
  let opened: Awaited<ReturnType<typeof openPortfolioForServer>>;
  const openedAt = now();
  try {
    opened = await openPortfolioForServer({ dataDir, backupDir, now: openedAt, timeZone: zone });
  } catch (error) {
    app.log.error(error instanceof Error ? error.message : String(error));
    throw error;
  }
  const { portfolio, preMigrationBackup } = opened;
  // Ticket 101, risco 5: a Lixeira só esvazia depois de uma cópia que deu certo nesta partida,
  // para que o item apagado de vez sempre exista em pelo menos uma cópia. Sem cópia, nada sai.
  let backupOk = false;
  let backupAt = openedAt;
  if (preMigrationBackup) {
    // A cópia de antes da migração já vale como a desta partida (ADR 0007), também para a Lixeira.
    backupOk = true;
    app.log.info(`Cópia feita antes de atualizar o banco: ${preMigrationBackup.name}`);
    if (preMigrationBackup.cleanupError)
      app.log.warn(
        `Cópia feita, mas não consegui apagar as cópias antigas: ${preMigrationBackup.cleanupError.message}`,
      );
  }

  // Backup na partida (spec M0, decisão 8). Se falhar, o sistema liga mesmo assim e avisa no log.
  if (backupDir !== undefined && !preMigrationBackup) {
    backupAt = now();
    try {
      const { name, cleanupError } = await portfolio.backup(backupDir, { now: backupAt });
      backupOk = true;
      app.log.info(`Backup feito: ${name}`);
      // A cópia está feita; só a remoção das antigas falhou.
      if (cleanupError)
        app.log.warn(`Backup feito, mas não consegui apagar as cópias antigas: ${cleanupError.message}`);
    } catch (error) {
      app.log.warn(`Não consegui fazer o backup: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (backupOk) purgeTrash(portfolio, backupAt, app.log);
  // 603b (revisão do 603a): os arquivos soltos também só saem depois de uma cópia que deu certo.
  if (backupOk) cleanAttachments(portfolio, now(), app.log);

  const allowedHosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
  const allowedOrigins = new Set([...allowedHosts].map((host) => `http://${host}`));

  // ADR 0005: só o próprio sistema. Host estranho (DNS rebinding) e gravação de outro site são recusados.
  app.addHook("onRequest", async (request: FastifyRequest, reply: FastifyReply) => {
    if (!allowedHosts.has(request.headers.host ?? "")) return forbidden(reply);
    if (UNSAFE_METHODS.has(request.method)) {
      if (!allowedOrigins.has(request.headers.origin ?? "")) return forbidden(reply);
      const type = request.headers["content-type"] ?? "";
      // 603a: a única exceção ao JSON é o envio de anexo, e só com um dos 4 tipos aceitos.
      if (!type.toLowerCase().startsWith("application/json") && !isAttachmentUpload(request, type)) {
        return reply.code(415).send({ code: "unsupported_media_type", message: "Envie os dados em JSON." });
      }
    }
  });

  app.addHook("onSend", async (_request, reply) => {
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "no-referrer");
    // O "Abrir" do anexo põe a própria CSP (ADR 0009); o resto fica com a de sempre.
    if (!reply.hasHeader("content-security-policy"))
      reply.header(
        "content-security-policy",
        "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      );
  });

  app.setErrorHandler((error, request, reply) => {
    if (isValidationError(error)) return reply.code(400).send({ code: error.code, fields: error.fields });
    if (isConflictError(error)) return reply.code(409).send({ code: error.code, message: error.message });
    const status = (error as { statusCode?: number }).statusCode;
    if ((error as { code?: string }).code === "FST_ERR_CTP_BODY_TOO_LARGE" && ATTACHMENT_ROUTE.test(request.url)) {
      const length = Number(request.headers["content-length"]);
      const message = ATTACHMENT_MESSAGES.tooBig(Number.isFinite(length) && length > 0 ? length : null);
      return reply.code(413).send({ code: "attachment_rejected", message });
    }
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send({ code: "bad_request", message: "Pedido inválido." });
    }
    request.log.error(error);
    return reply.code(500).send({ code: "internal", message: "Algo deu errado. Tente de novo." });
  });

  app.get("/api/health", async () => ({ ok: true }));

  app.get<{ Querystring: { year?: string } }>("/api/deliveries", async (request) => {
    const { year } = request.query;
    return portfolio.deliveries.list(year === undefined ? {} : { year: parseYear(year) });
  });

  app.post("/api/deliveries", async (request, reply) => {
    const delivery = portfolio.deliveries.create(request.body);
    return reply.code(201).send(delivery);
  });

  app.get<{ Querystring: { year?: string } }>("/api/dashboard", async (request) => {
    const { year } = request.query;
    const chosen = year === undefined ? currentYear(zone) : parseYear(year);
    return { year: chosen, ...portfolio.dashboard(chosen) };
  });

  // Ticket 101: editar, apagar para a Lixeira e restaurar.
  registerTrashRoutes(app, portfolio);
  registerPdiRoutes(app, portfolio);
  // Ticket 201: tipos simples na base comum. 202 e 203 acrescentam uma linha cada.
  registerRecordRoutes(app, "feedbacks", portfolio.feedbacks, "Este Feedback não existe ou está na Lixeira.");
  registerRecordRoutes(app, "courses", portfolio.courses, "Este Curso não existe ou está na Lixeira.");
  registerRecordRoutes(app, "competencies", portfolio.competencies, "Esta Competência não existe ou está na Lixeira.");
  registerRecordRoutes(app, "appraisals", portfolio.appraisals, "Esta Avaliação não existe ou está na Lixeira.");
  registerAttachmentRoutes(app, portfolio);
  // Ticket 203: Resultados. A contagem por Entrega vem do core (confirmação de apagar a Entrega, critério 7).
  app.get<{ Querystring: { deliveryId?: string } }>("/api/outcomes/count", async (request, reply) => {
    const raw = request.query.deliveryId ?? "";
    if (!/^\d{1,15}$/.test(raw) || Number(raw) === 0)
      return reply.code(400).send({ code: "validation", fields: { deliveryId: "Escolha uma Entrega." } });
    return { count: portfolio.outcomes.countByDelivery(Number(raw)) };
  });
  registerRecordRoutes(app, "outcomes", portfolio.outcomes, "Este Resultado não existe ou está na Lixeira.");

  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith("/api/"))
      return reply.code(404).send({ code: "not_found", message: "Rota não existe." });
    return reply.code(404).type("text/plain; charset=utf-8").send("Página não encontrada.");
  });

  if (existsSync(webDir)) {
    await app.register(fastifyStatic, { root: webDir, index: "index.html" });
  } else {
    app.get("/", async (_request, reply) =>
      reply.code(503).type("text/plain; charset=utf-8").send("A tela ainda não foi compilada. Rode: npm run build"),
    );
  }

  app.addHook("onClose", async () => portfolio.close());

  return app;
}
