// Ticket 201 · Critério 8 e R7: o script de ensaio Docker, lido como texto (não roda Docker aqui; a execução real
// é feita uma vez pelo Tester, com --from 951be29 --to <HEAD>, e fica registrada em docs/specs/tests/201.md).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..", "..");
const SCRIPT = join(ROOT, "scripts", "docker-rehearsal.ts");
const source = () => readFileSync(SCRIPT, "utf8");

describe("201 · R7 · scripts/docker-rehearsal.ts", () => {
  it("existe e roda por npm run rehearse:docker, fora do npm run check", () => {
    expect(existsSync(SCRIPT)).toBe(true);
    const scripts = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).scripts as Record<string, string>;
    expect(scripts["rehearse:docker"]).toMatch(/scripts[/\\]docker-rehearsal\.ts/);
    expect(scripts.check).not.toMatch(/rehears/);
  });

  it("R7a · nunca cita os recursos reais nem chama docker compose", () => {
    const text = source();
    expect(text).not.toMatch(/portfolio-carreira/);
    expect(text).not.toMatch(/portfolio-data/);
    expect(text).not.toMatch(/backups\//);
    expect(text).not.toMatch(/docker[\s"',]+compose/);
  });

  it("R7a · todos os nomes vêm do prefixo m2-ensaio, e há uma recusa para nome sem o prefixo", () => {
    const text = source();
    for (const name of ["m2-ensaio-app", "m2-ensaio-data", "m2-ensaio-from", "m2-ensaio-to"]) {
      expect(text.includes(name) || text.includes(name.replace("m2-ensaio", "$" + "{PREFIX}"))).toBe(true);
    }
    expect(text).toMatch(/["'`]m2-ensaio["'`]/);
    expect(text).toMatch(/startsWith\(/);
  });

  it("R7c/d/f · porta 3399 só em 127.0.0.1, cópias dentro do volume, NEW_KINDS com feedback, limpeza em finally", () => {
    const text = source();
    expect(text).toMatch(/127\.0\.0\.1:3399:3000/);
    expect(text).toMatch(/BACKUP_DIR=\/data\/backups/);
    expect(text).toMatch(/NEW_KINDS[\s\S]{0,200}feedback/);
    expect(text).toMatch(/finally/);
    expect(text).toMatch(/--cleanup-only/);
    expect(text).toMatch(/git["'`,\s]+worktree["'`,\s]+prune/);
    expect(text).not.toMatch(/-v\s+["'`]?[A-Za-z]:\\/); // nenhuma pasta do Windows montada
  });
});
