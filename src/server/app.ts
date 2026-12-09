import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyReply, type FastifyRequest, type FastifyServerOptions } from "fastify";
import { isValidationError, openPortfolio, parseYear } from "../core/index.ts";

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
  const portfolio = openPortfolio({ dataDir });
  const app = Fastify({ logger, bodyLimit: 64 * 1024 });
  const zone = timeZone ?? process.env.TZ;

  // Backup na partida (spec M0, decisão 8). Se falhar, o sistema liga mesmo assim e avisa no log.
  if (backupDir !== undefined) {
    try {
      const { name, cleanupError } = await portfolio.backup(backupDir, { now: now() });
      app.log.info(`Backup feito: ${name}`);
      // A cópia está feita; só a remoção das antigas falhou.
      if (cleanupError)
        app.log.warn(`Backup feito, mas não consegui apagar as cópias antigas: ${cleanupError.message}`);
    } catch (error) {
      app.log.warn(`Não consegui fazer o backup: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const allowedHosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
  const allowedOrigins = new Set([...allowedHosts].map((host) => `http://${host}`));

  // ADR 0005: só o próprio sistema. Host estranho (DNS rebinding) e gravação de outro site são recusados.
  app.addHook("onRequest", async (request: FastifyRequest, reply: FastifyReply) => {
    if (!allowedHosts.has(request.headers.host ?? "")) return forbidden(reply);
    if (UNSAFE_METHODS.has(request.method)) {
      if (!allowedOrigins.has(request.headers.origin ?? "")) return forbidden(reply);
      const type = request.headers["content-type"] ?? "";
      if (!type.toLowerCase().startsWith("application/json")) {
        return reply.code(415).send({ code: "unsupported_media_type", message: "Envie os dados em JSON." });
      }
    }
  });

  app.addHook("onSend", async (_request, reply) => {
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "no-referrer");
    reply.header(
      "content-security-policy",
      "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    );
  });

  app.setErrorHandler((error, request, reply) => {
    if (isValidationError(error)) return reply.code(400).send({ code: error.code, fields: error.fields });
    const status = (error as { statusCode?: number }).statusCode;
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
