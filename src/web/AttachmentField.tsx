import { type RefObject, useRef } from "react";
import { formatSize } from "./format.ts";

/** 603: anexo guardado (o que a API devolve em `attachment`). */
export type Attachment = { name: string; mime: string; size: number };
/** O que a gaveta fará ao salvar: nada, enviar um arquivo ou remover o atual. */
export type AttachmentChange = { kind: "none" } | { kind: "file"; file: File } | { kind: "remove" };

export const MAX_BYTES = 20 * 1024 * 1024;
export const TYPE_ERROR = "Esse tipo de arquivo não é aceito. Use PDF, PNG, JPEG ou WebP.";
const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp,.pdf,.png,.jpg,.jpeg,.webp";

export const sizeError = (bytes: number) => `O arquivo tem ${Math.round(bytes / (1024 * 1024))} MB. O limite é 20 MB.`;

export const attachmentOf = (item: Record<string, unknown> | null): Attachment | null =>
  (item?.attachment as Attachment | null | undefined) ?? null;

type Props = {
  id: string;
  legend: string;
  /** Endereço do "Abrir" do anexo salvo. */
  href: string;
  saved: Attachment | null;
  change: AttachmentChange;
  error: string;
  /** Botão que recebe o foco quando há erro (Escolher arquivo ou Trocar). */
  focusRef: RefObject<HTMLButtonElement | null>;
  onChange: (change: AttachmentChange) => void;
  onError: (message: string) => void;
};

/** Campo "Certificado" / "Documento da Avaliação": tudo vale só ao salvar a gaveta. */
export function AttachmentField({ id, legend, href, saved, change, error, focusRef, onChange, onError }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const pick = () => input.current?.click();

  function chosen(file: File | undefined) {
    if (input.current) input.current.value = "";
    if (!file) return;
    if (file.size > MAX_BYTES) {
      onError(sizeError(file.size));
      focusRef.current?.focus();
      return;
    }
    onError("");
    onChange({ kind: "file", file });
  }

  const pickButton = (label: string) => (
    <button ref={focusRef} type="button" className="lnk att-btn" onClick={pick}>
      {label}
    </button>
  );

  let body: React.ReactNode;
  if (change.kind === "file") {
    body = (
      <>
        <p className="att-name">
          {change.file.name} · {formatSize(change.file.size)} · será enviado ao salvar
        </p>
        <div className="att-actions">
          {pickButton("Trocar")}
          <button type="button" className="lnk att-btn" onClick={() => onChange({ kind: "none" })}>
            Remover
          </button>
        </div>
      </>
    );
  } else if (change.kind === "remove" && saved) {
    body = (
      <>
        <p className="att-name">{saved.name} será removido ao salvar.</p>
        <div className="att-actions">
          <button type="button" className="lnk att-btn" onClick={() => onChange({ kind: "none" })}>
            Desfazer
          </button>
        </div>
      </>
    );
  } else if (saved) {
    body = (
      <>
        <p className="att-name">
          {saved.name} · {formatSize(saved.size)}
        </p>
        <div className="att-actions">
          <a className="att-open" href={href} target="_blank" rel="noopener noreferrer">
            Abrir
          </a>
          {pickButton("Trocar")}
          <button type="button" className="lnk att-btn" onClick={() => onChange({ kind: "remove" })}>
            Remover
          </button>
        </div>
      </>
    );
  } else {
    body = (
      <div className="att-actions">
        {pickButton("Escolher arquivo")}
        <span className="meta">PDF, PNG, JPEG ou WebP, até 20 MB.</span>
      </div>
    );
  }

  return (
    <fieldset className="field att" id={id}>
      <legend className="q">{legend}</legend>
      {body}
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => chosen(e.currentTarget.files?.[0])}
      />
      {error ? (
        <p className="field-err" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/** Envia ou remove o anexo depois de salvar o item. Lança AttachmentError com o status. */
export class AttachmentError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Tipo pela assinatura (os primeiros bytes), não pelo nome: PDF, PNG, JPEG ou WebP; null nos outros. */
async function sniff(file: File): Promise<string | null> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const has = (at: number, bytes: number[]) => bytes.every((v, i) => b[at + i] === v);
  if (has(0, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  if (has(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (has(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (has(0, [0x52, 0x49, 0x46, 0x46]) && has(8, [0x57, 0x45, 0x42, 0x50])) return "image/webp";
  return null;
}

export async function applyAttachment(plural: string, id: number, change: AttachmentChange): Promise<void> {
  if (change.kind === "none") return;
  const url = `/api/${plural}/${id}/attachment`;
  const mime = change.kind === "file" ? await sniff(change.file) : null;
  if (change.kind === "file" && !mime) throw new AttachmentError(400, TYPE_ERROR);
  let res: Response;
  try {
    res =
      change.kind === "file"
        ? await fetch(url, {
            method: "PUT",
            headers: {
              "content-type": mime ?? "application/pdf",
              "x-file-name": encodeURIComponent(change.file.name),
            },
            body: change.file,
          })
        : await fetch(url, { method: "DELETE", headers: { "content-type": "application/json" }, body: "{}" });
  } catch {
    throw new AttachmentError(0, "");
  }
  if (res.ok || (change.kind === "remove" && res.status === 404)) return;
  const body = (await res.json().catch(() => null)) as { message?: string } | null;
  throw new AttachmentError(res.status, body?.message ?? "");
}

/** Linha da lista: "Certificado: nome (tamanho)" e o link Abrir em nova aba. */
export function AttachmentLine({
  item,
  plural,
  label,
  title,
}: {
  item: { id: number; attachment?: unknown };
  plural: string;
  label: string;
  title: string;
}) {
  const a = attachmentOf(item);
  if (!a) return null;
  return (
    <span className="meta att-line">
      {label}: {a.name} ({formatSize(a.size)}){" "}
      <a
        className="att-open"
        href={`/api/${plural}/${item.id}/attachment`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Abrir ${label} de ${title} (abre em nova aba)`}
      >
        Abrir
      </a>
    </span>
  );
}
