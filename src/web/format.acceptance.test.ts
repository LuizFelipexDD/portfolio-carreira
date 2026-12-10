// Ticket 202 · Critério 9 e R7 (acerto do M1): datas e prazos formatados num lugar só, src/web/format.ts.
// Lê só o texto dos arquivos de tela: nenhum outro arquivo de src/web monta data por conta própria, e format.ts
// continua exportando tudo o que já exportava (o 203 usa em paralelo). O texto mostrado é provado na tela (e2e).
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as format from "./format.ts";

const WEB = fileURLToPath(new URL("./", import.meta.url));
const screens = readdirSync(WEB).filter((n) => /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) && n !== "format.ts");

/** Jeitos de montar data à mão que só podem morar em format.ts. */
const DATE_BUILDERS: [string, RegExp][] = [
  ["Intl.DateTimeFormat", /Intl\.DateTimeFormat/],
  ["toLocaleDateString / toLocaleString", /\.toLocale(Date)?String\(/],
  ['split("-").reverse()', /split\(\s*["'`]-["'`]\s*\)\s*\.reverse\(\)/],
];

describe("202 · R7 · format.ts é o único lugar que formata data e prazo", () => {
  it.each(screens)("%s não formata data por conta própria", (file) => {
    const text = readFileSync(`${WEB}${file}`, "utf8");
    const found = DATE_BUILDERS.filter(([, re]) => re.test(text)).map(([name]) => name);
    expect(found, `${file} deve chamar uma função de format.ts`).toEqual([]);
  });

  it("format.ts não renomeia nem remove o que já exportava", () => {
    for (const name of ["todayIso", "greetingDate", "deliveryDate", "shortNumericDate", "daysLeftInTrash"]) {
      expect(typeof (format as Record<string, unknown>)[name], name).toBe("function");
    }
  });

  it("Os formatos antigos não mudam (mesmo texto das telas do M1)", () => {
    expect(format.deliveryDate("2026-11-20")).toBe(
      new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
        new Date("2026-11-20T00:00:00Z"),
      ),
    );
    expect(format.deliveryDate("2026-01-01")).toMatch(/^1 de jan\.? de 2026$/);
  });
});
