// Rotas dos anexos (ticket 603a, ADR 0009): PUT, GET e DELETE em /api/courses/:id/attachment e /api/appraisals/:id/attachment.
// O arquivo vem cru no corpo (até 20 MB só aqui), o nome em X-File-Name. Host e Origin continuam no gancho de app.ts.
import { existsSync, readFileSync } from "node:fs";
import type { FastifyInstance } from "fastify";
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_MIMES,
  AttachmentError,
  type AttachmentOwner,
  type Portfolio,
} from "../core/index.ts";

/** Rota do anexo, para o gancho de app.ts abrir a exceção de tipo só aqui. */
export const ATTACHMENT_ROUTE = /^\/api\/(courses|appraisals)\/[^/?]+\/attachment(?:\?.*)?$/;

/** Cabeçalhos de "Abrir" (ADR 0009, muda o ADR 0005): na própria aba, sem adivinhar tipo e sem guardar. */
export const ATTACHMENT_CSP = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'";

const ROUTES: { plural: string; owner: AttachmentOwner; notFound: string }[] = [
  { plural: "courses", owner: "course", notFound: "Este Curso não existe ou está na Lixeira." },
  { plural: "appraisals", owner: "appraisal", notFound: "Esta Avaliação não existe ou está na Lixeira." },
];

const parseId = (raw: string): number | null => (/^\d{1,15}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null);

/** filename* do RFC 5987: tudo fora de letras, números e -._~ vai codificado. */
const encodeFileName = (name: string) =>
  encodeURIComponent(name).replace(/['()*!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

type IdParams = { Params: { id: string } };

export function registerAttachmentRoutes(app: FastifyInstance, portfolio: Portfolio) {
  // Escopo próprio: o leitor de arquivo cru e o limite de 20 MB valem só nestas rotas.
  app.register(async (scope) => {
    scope.addContentTypeParser(
      [...ATTACHMENT_MIMES],
      { parseAs: "buffer", bodyLimit: ATTACHMENT_MAX_BYTES },
      (_r, body, done) => done(null, body),
    );

    for (const { plural, owner, notFound } of ROUTES) {
      const url = `/api/${plural}/:id/attachment`;
      const missing = { code: "not_found", message: notFound } as const;

      scope.put<IdParams>(url, async (request, reply) => {
        const id = parseId(request.params.id);
        const bytes = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
        const raw = request.headers["x-file-name"];
        try {
          const saved =
            id === null ? null : portfolio.attachments.save(owner, id, bytes, Array.isArray(raw) ? raw[0] : raw);
          return saved ? reply.code(201).send(saved) : reply.code(404).send(missing);
        } catch (error) {
          if (error instanceof AttachmentError)
            return reply.code(error.status).send({ code: "attachment_rejected", message: error.message });
          throw error;
        }
      });

      scope.get<IdParams>(url, async (request, reply) => {
        const id = parseId(request.params.id);
        const found = id === null ? null : portfolio.attachments.open(owner, id);
        if (!found) return reply.code(404).send({ code: "not_found", message: "Este item não tem anexo." });
        // 603b: a linha existe, mas o arquivo sumiu da pasta: 404, não 500.
        if (!existsSync(found.path))
          return reply.code(404).send({ code: "not_found", message: "Não foi possível abrir o arquivo." });
        return reply
          .type(found.mime)
          .header("content-disposition", `inline; filename*=UTF-8''${encodeFileName(found.name)}`)
          .header("cache-control", "no-store")
          .header("cross-origin-resource-policy", "same-origin")
          .header("content-security-policy", ATTACHMENT_CSP)
          .send(readFileSync(found.path));
      });

      scope.delete<IdParams>(url, async (request, reply) => {
        const id = parseId(request.params.id);
        if (id === null || !portfolio.attachments.remove(owner, id)) return reply.code(404).send(missing);
        return reply.code(204).send();
      });
    }
  });
}
