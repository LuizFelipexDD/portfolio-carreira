// Ticket 604b (criterio 9) · O README "Conectar ao Claude Code" ensina a gravar: 3 exemplos e o aviso da Lixeira.
// Escrito ANTES do texto. Teste de documentação: lê o README real do repositório.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const readme = readFileSync(join(import.meta.dirname, "..", "..", "README.md"), "utf8").replace(/\r\n/g, "\n");
const start = readme.indexOf("## Conectar ao Claude Code");
const section = readme.slice(start, readme.indexOf("\n## ", start + 5));

describe("604b · README 'Conectar ao Claude Code' (critério 9)", () => {
  it("a seção existe e não diz mais que a IA só lê", () => {
    expect(start).toBeGreaterThan(-1);
    expect(section).not.toMatch(/só lê|vem depois/i);
  });

  it("traz ao menos 3 exemplos de pedido de gravação entre aspas (registrar, editar, apagar/marcar)", () => {
    const writes = section
      .split("\n")
      .filter((l) => /^\s*[-*]\s+"/.test(l))
      .filter((l) =>
        /\b(registr|anot|cri[ae]|adicion|muda|edit|atualiz|apag|exclu|remov|marc|restaur|cadastr)/i.test(l),
      );
    expect(writes.length).toBeGreaterThanOrEqual(3);
    expect(section).toMatch(/\b(registr|apag|edit|marc)/i);
  });

  it("avisa que apagar vai para a Lixeira e que dá para restaurar", () => {
    expect(section).toMatch(/Lixeira/);
    expect(section).toMatch(/restaur|desfaz|volta/i);
  });

  it("avisa da cópia de segurança antes de gravar e não promete o que a IA não faz (apagar de vez, anexos)", () => {
    expect(section).toMatch(/cópia de segurança/i);
    expect(section).not.toMatch(/apagar de vez|apaga para sempre|enviar anexo|anexar arquivo/i);
  });
});
