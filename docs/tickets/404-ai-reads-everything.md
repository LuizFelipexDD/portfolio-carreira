# 404 · A IA lê Feedbacks, Cursos, Resultados e o PDI
Marco: 4 · Rótulo: AFK · Bloqueado por: nada · Risco: não (só leitura; o Arquiteto confirma)

## Resultado para o usuário
No Claude Code ou Claude Desktop, perguntar "o que eu preciso fazer esta semana?" ou "quais Feedbacks recebi?" funciona: a IA vê os Feedbacks, os Cursos, os Resultados e o PDI (Objetivos com Ações, prazos e situação), além das Entregas. Ela só lê.

## Critérios de aceite
1. Dado Feedbacks salvos, quando a IA os pede, então recebe todos, do mais recente ao mais antigo, com data, de quem, contexto, tipo (Elogio ou Ponto de melhoria) e o texto.
2. Dado Cursos salvos, a IA os recebe com nome, instituição, situação, data de conclusão, carga horária e o que aprendeu. "Em andamento" primeiro, depois do mais recente ao mais antigo.
3. Dado Resultados salvos, a IA os recebe com descrição, métrica, data e o título das Entregas ligadas (só as não apagadas), do mais recente ao mais antigo.
4. Dado o PDI, a IA o recebe por prazo (Curto, Médio, Longo), com cada Objetivo e suas Ações (título, prazo, situação e se está atrasada). Objetivo sem texto aparece como "Sem objetivo definido".
5. Itens que estão na Lixeira não aparecem para a IA, em nenhum tipo.
6. A IA continua sem poder gravar, editar ou apagar: nenhuma ferramenta nova escreve nos dados.
7. As Entregas continuam como hoje (nada muda para quem já usa).
8. Textos e erros em português. Pedido com tipo inválido devolve mensagem clara dizendo quais tipos existem.
9. O README (ou o guia de conexão) ganha 3 perguntas de exemplo: "o que preciso fazer esta semana?", "quais Feedbacks recebi no trimestre?" e "quais Resultados tive este ano?".

## Riscos e cuidados
Só lê dados reais pelo MCP (a IA roda no Docker do usuário, mas este ticket não mexe nele, nem nas cópias nem no banco). Sem migração e sem gravar. Resposta grande: o Arquiteto define um limite sensato e como a IA vê que a lista foi cortada.
Toca em ticket aberto ao mesmo tempo? O 403 mexe só em `src/web` e na conta do Painel. Se a conta nova for no core compartilhado, avise antes de editar o mesmo arquivo.
Sem tela nova: cuidados de tela não se aplicam.

## Decisões já tomadas (PM)
- Só leitura neste marco. A IA gravar fica para outro marco.
- A forma técnica (estender a ferramenta que lista ou criar novas) é do Arquiteto, registrada em `docs/ARCHITECTURE.md` e na seção abaixo.
- Os dados de teste ficam em `.tmp/`; nunca o banco real.

## Decisões técnicas (Arquiteto)
(a preencher pelo Arquiteto antes da construção)

## O que ler
docs/TEAM.md, este ticket, docs/ARCHITECTURE.md. Técnicos: `src/mcp/server.ts`, `src/mcp/main.ts`, `src/core/index.ts`, `src/core/records.ts`, `src/core/pdi.ts`, `src/core/trash.ts` e os testes `src/mcp/*.test.ts`.

## Onde testar (costuras)
MCP (Vitest + InMemoryTransport): cada tipo, ordem, Lixeira escondida, sem ferramenta de escrita, erro de tipo inválido. Conexão real fica no 405.

## Fora de escopo
Gravar, editar ou apagar pela IA; ler o conteúdo de PDFs; Competências e Avaliações; mudar a tela.
