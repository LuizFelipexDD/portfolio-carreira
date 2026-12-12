// Apoio dos testes do 603 (anexos): arquivos de verdade (assinatura certa), recusados e utilitários.
import { createHash } from "node:crypto";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export const MB = 1024 * 1024;
export const sha256 = (data: Buffer | string): string => createHash("sha256").update(data).digest("hex");

const filler = (n: number, seed: number) => Buffer.from(Array.from({ length: n }, (_, i) => (i * 7 + seed) % 251));

export const PDF = Buffer.concat([
  Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\n"),
  filler(300, 1),
  Buffer.from("\n%%EOF\n"),
]);
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
export const JPEG = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
  Buffer.from("JFIF\0"),
  filler(200, 3),
  Buffer.from([0xff, 0xd9]),
]);
export const WEBP = (() => {
  const body = Buffer.concat([Buffer.from("WEBP"), Buffer.from("VP8 "), Buffer.from([40, 0, 0, 0]), filler(40, 5)]);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(body.length);
  return Buffer.concat([Buffer.from("RIFF"), size, body]);
})();

/** Não são nenhum dos 4 tipos, mesmo com o nome ou o Content-Type de PDF. */
export const EXE_AS_PDF = Buffer.concat([Buffer.from("MZ\x90\x00\x03"), filler(200, 9)]);
export const HTML_AS_PDF = Buffer.from("<!doctype html><html><body><script>alert(1)</script></body></html>");
export const SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><script>alert(1)</script></svg>',
);

/** Todos os arquivos de uma pasta (caminhos relativos, com /), vazio se a pasta não existe. */
export function listFiles(dir: string, prefix = ""): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? listFiles(path, `${prefix}${name}/`) : [`${prefix}${name}`];
    })
    .sort();
}

/** PDF válido com exatamente `size` bytes. */
export const pdfOfSize = (size: number): Buffer => {
  const out = Buffer.alloc(size);
  PDF.copy(out, 0, 0, Math.min(PDF.length, size));
  return out;
};
