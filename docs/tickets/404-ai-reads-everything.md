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
1. **Estender `list_items`, sem ferramenta nova.** `kind` passa a `delivery | feedback | course | outcome | pdi`. Continua a única ferramenta, com `readOnlyHint: true`. Motivo: 1 ferramenta só, a IA já a conhece e nada muda para `delivery` (critério 7).
2. **Mecanismo genérico em `src/mcp`:** uma tabela `kind → { listar, linha de texto, item estruturado }`. Cada tipo é uma entrada nela; o handler é um só. Só leitura pelo core que já existe: `deliveries.list`, `feedbacks.list`, `courses.list`, `outcomes.list`, `pdi.get`. **Não mexer em `src/core`** (o 403 mexe lá).
3. **Ordem:** a do core, sem reordenar no MCP (Feedback e Resultado: data desc; Curso: "Em andamento" primeiro, depois conclusão desc; PDI: curto, médio, longo).
4. **Formato** (`content` em texto para ler e `structuredContent.items` com os mesmos campos, sem `createdAt/updatedAt`). Rótulos iguais aos da tela (`Pdi.tsx`, `feedbackUi.tsx`, `courseUi.tsx`); campo vazio vira "não informado":
   - Feedback: `- 2026-11-03 · Elogio · de Ana · 1:1 · <texto>` · `{ id, date, giver, context, type, said }`
   - Curso: `- <nome> · <instituição> · Em andamento | Concluído em AAAA-MM-DD · 40 h · Aprendi: <texto>` · `{ id, name, institution, status, completedOn, hours, learned }`
   - Resultado: `- 2026-10-01 · <descrição> · Métrica: <x> · Entregas: <título>; <título>` · `{ id, date, description, metric, deliveries: [{ id, date, title }] }`
   - PDI: título por prazo ("Curto prazo"…), depois `Objetivo: <texto>` e as Ações `  - <título> · prazo AAAA-MM-DD | sem prazo · A fazer | Em andamento | Feita [· ATRASADA]` · `structuredContent.blocks: [{ term, goals: [{ id, text, actions: [{ id, title, dueDate, status, overdue }] }] }]`. Objetivo com texto vazio sai como "Sem objetivo definido" (`NO_GOAL_TEXT`).
5. **`year`:** vale para `delivery`, `feedback` e `outcome` (filtra por `date`; nos dois novos, no próprio MCP sobre a lista do core). Com `course` ou `pdi` devolve `isError`: "O filtro de ano vale só para Entregas, Feedbacks e Resultados."
6. **Limite:** até 100 itens **ou** 30.000 caracteres no texto, o que vier antes; item que não cabe inteiro não entra (nunca cortar no meio de um texto). Quando corta: `structuredContent` traz `total` e `truncated: true`, e o texto termina com "Mostrando N de T, do mais recente. Use 'year' para ver um ano." Sem corte: `truncated: false`. O PDI não tem corte (é pequeno).
7. **Tipo inválido:** o `enum` de `kind` fica no esquema (o teste do 7 confere) com erro próprio em português: "Tipo inválido. Use um destes: delivery (Entregas), feedback (Feedbacks), course (Cursos), outcome (Resultados), pdi (PDI)." A chamada volta com `isError` e essa frase no texto.
8. **Lixeira:** garantida pelo core (todas as listas e `pdi.get` já filtram `deleted_at IS NULL`; Resultado esconde Entrega ligada que está na Lixeira). O MCP não lê a Lixeira e não ganha `list_trash`.
9. **Nada escreve:** o servidor registra só `list_items`; o handler só chama `list`/`get`.
10. README: as 3 perguntas do critério 9 na seção "Conectar ao Claude Code"; a frase "Por enquanto só Entregas" sai.

**Riscos e cuidados (Arquiteto):** risco confirmado como **não** (só lê, sem migração, sem Docker). Regra: os testes usam banco em memória ou pasta em `.tmp/`; ninguém cria `.mcp.json` nem roda o MCP contra o container real; `main.ts` continua com `migration: "new-database-only"`.

**Como o Tester prova (costura MCP, Vitest + `InMemoryTransport`):**
- `listTools` devolve só `list_items`, com `readOnlyHint: true` e `kind.enum` com os 5 tipos.
- Um `Portfolio` de teste em que `create`, `update`, `remove`, `restore`, `purge` e `backup` lançam erro: chamar os 5 tipos passa sem nenhum lançar.
- Cada tipo: campos e ordem dos critérios 1 a 4; um item de cada tipo apagado (e uma Entrega ligada apagada) não aparece.
- 101 Feedbacks → 100 itens, `truncated: true`, `total: 101` e a frase final; Feedbacks longos (5.000 caracteres) cortam pelos 30.000 sem item pela metade.
- `kind: "xyz"` → `isError` com os 5 tipos; `course` com `year` → `isError` com a frase do item 5.

## O que ler
docs/TEAM.md, este ticket, docs/ARCHITECTURE.md. Técnicos: `src/mcp/server.ts`, `src/mcp/main.ts`, `src/core/index.ts`, `src/core/records.ts`, `src/core/pdi.ts`, `src/core/trash.ts` e os testes `src/mcp/*.test.ts`.

## Onde testar (costuras)
MCP (Vitest + InMemoryTransport): cada tipo, ordem, Lixeira escondida, sem ferramenta de escrita, erro de tipo inválido. Conexão real fica no 405.

## Fora de escopo
Gravar, editar ou apagar pela IA; ler o conteúdo de PDFs; Competências e Avaliações; mudar a tela.
