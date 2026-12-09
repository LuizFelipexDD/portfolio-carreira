// Adaptador MCP (ADR 0004): fino, recebe o Portfólio já aberto e só traduz para o protocolo.
// Quem abre e fecha a pasta de dados é o main.ts (ou o teste).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { type Delivery, isValidationError, type Portfolio, parseYear } from "../core/index.ts";

type Item = Pick<Delivery, "id" | "date" | "title">;

const describeItems = (items: Item[], year?: number): string => {
  const scope = year === undefined ? "" : ` em ${year}`;
  if (items.length === 0) return `Nenhuma Entrega registrada${scope}.`;
  const header =
    items.length === 1 ? `1 Entrega${scope}:` : `${items.length} Entregas${scope}, da mais recente para a mais antiga:`;
  return [header, ...items.map((i) => `- ${i.date} · ${i.title}`)].join("\n");
};

export function createMcpServer({ portfolio }: { portfolio: Portfolio }): McpServer {
  const server = new McpServer({ name: "portfolio", version: "0.1.0" });

  server.registerTool(
    "list_items",
    {
      title: "Listar itens do portfólio",
      description:
        "Lista os itens do Portfólio de Carreira do usuário. Por enquanto só existe o tipo 'delivery' (Entregas: o que a pessoa fez, com data e título). Devolve da mais recente para a mais antiga; itens na Lixeira não aparecem. Use 'year' para ver só um ano.",
      inputSchema: {
        kind: z.enum(["delivery"]).describe("Tipo de item. No momento só 'delivery' (Entrega)."),
        year: z
          .number()
          .int()
          .optional()
          .describe("Ano com 4 dígitos, por exemplo 2026. Sem ele, lista todos os anos."),
      },
      outputSchema: {
        items: z.array(z.object({ id: z.number(), date: z.string(), title: z.string() })),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ year }) => {
      let checkedYear: number | undefined;
      try {
        checkedYear = year === undefined ? undefined : parseYear(year);
      } catch (error) {
        if (isValidationError(error)) return { isError: true, content: [{ type: "text", text: error.message }] };
        throw error;
      }
      const items: Item[] = portfolio.deliveries
        .list(checkedYear === undefined ? {} : { year: checkedYear })
        .map(({ id, date, title }) => ({ id, date, title }));
      return {
        structuredContent: { items },
        content: [{ type: "text", text: describeItems(items, checkedYear) }],
      };
    },
  );

  return server;
}
