/**
 * Seed de desenvolvimento (spec M0, decisão 9).
 * Grava 5 Entregas com "(exemplo)" no título, só em ./.data-dev/.
 * Recusa rodar se a pasta de dados for /data ou qualquer outra.
 */
import path from "node:path";
import { openPortfolio } from "../core/index.ts";

const DEV_DIR = path.resolve(".data-dev");
const requested = path.resolve(process.env.DATA_DIR ?? DEV_DIR);

// Qualquer pasta diferente de ./.data-dev (incluindo /data, a do Docker) é recusada.
if (requested !== DEV_DIR) {
  console.error(`Seed recusado: só grava em ${DEV_DIR} (pedido: ${requested}).`);
  process.exit(1);
}

const timeZone = process.env.TZ || "America/Sao_Paulo";
const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date()).split("-").map(Number) as [
  number,
  number,
  number,
];

/** Datas no ano atual, nunca no futuro. */
const dateFor = (monthsAgo: number): string => {
  const month = Math.max(1, m - monthsAgo);
  const day = month === m ? Math.min(10, d) : 10;
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

const EXAMPLES = [
  "Automatizei o relatório semanal de vendas (exemplo)",
  "Conduzi a migração do banco de dados sem parada (exemplo)",
  "Mentorei uma pessoa nova no time (exemplo)",
  "Reduzi o tempo de build pela metade (exemplo)",
  "Apresentei o resultado do trimestre para a diretoria (exemplo)",
];

const portfolio = openPortfolio({ dataDir: DEV_DIR, migration: "apply" });
try {
  if (portfolio.deliveries.list().some((e) => e.title.includes("(exemplo)"))) {
    console.log("Exemplos já existem. Nada foi gravado.");
  } else {
    EXAMPLES.forEach((title, i) => {
      portfolio.deliveries.create({ title, date: dateFor(i * 2) });
    });
    console.log(`${EXAMPLES.length} Entregas de exemplo gravadas em ${DEV_DIR}.`);
  }
} finally {
  portfolio.close();
}
