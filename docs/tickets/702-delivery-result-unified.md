# 702 · Resultado vira parte da Entrega
Marco: 7 · Trilha: completa · Rótulo: AFK · Bloqueado por: 701

## Resultado para o usuário
Registra o que entregou e o resultado no mesmo lugar. Não existe mais a tela Resultados.

## Critérios de aceite (Dado/Quando/Então)
1. No formulário de Entrega (novo e editar), "Resultado" e "Número ou métrica" aparecem à vista, opcionais.
2. A lista/cartão da Entrega mostra o resultado e o número quando preenchidos.
3. Não há "Resultados" no menu, no Painel nem em endereços antigos (o endereço antigo leva às Entregas, sem erro).
4. Dados antigos, na atualização: regras de "Decisões novas" em docs/specs/M7.md (uma Entrega, várias, várias Entregas, sem Entrega, Lixeira). Nenhum texto é perdido ou cortado, mesmo passando do limite do campo; editar depois não corta.
5. Pela IA, crio e edito Entrega com resultado e número; a leitura devolve os dois; não há mais ferramenta de Resultado separado, e um pedido antigo desse tipo recebe recusa clara em português.
6. Antes de migrar, há cópia do banco; uma falha no meio não deixa dados pela metade; rodar de novo não duplica.
7. Restaurar uma cópia antiga (de antes do Marco 7) aplica as mesmas regras.

## Riscos e cuidados (só na trilha completa; regra técnica do Arquiteto)

Regra técnica: **ADR 0011**, que é obrigatório ler.
- **Migração `0011-delivery-result.sql`:** só `ADD COLUMN`: `delivery.result`, `delivery.result_metric` e `outcome.merged_at`, todos `TEXT` que aceitam NULL. Sem `DROP`, `DELETE`, `RENAME` ou recriar tabela. As tabelas `outcome` e `outcome_delivery` ficam no banco.
- **Fusão:** `mergeOutcomes(db, now, ids?)` em `src/core/outcome-merge.ts`, uma transação `IMMEDIATE` que pega só os Resultados com `merged_at IS NULL`:
  - Os Resultados ligados entram em cada Entrega ligada, inclusive numa Entrega que está na Lixeira. Vêm do mais antigo ao mais novo (`date`, depois `id`), um por linha (`\n`). As métricas NULL são puladas. Se a Entrega já tem texto, o novo entra numa linha a mais no fim.
  - Um Resultado sem Entrega ativa nem na Lixeira (ou seja, as ligações foram purgadas) vira uma Entrega. `date`, `created_at` e `updated_at` vêm do Resultado. O título é a 1ª linha da descrição: até 100 letras, cortado no último espaço e com "…" se passar. A descrição inteira vai para `result`, e a métrica para `result_metric`.
  - Marca `merged_at = now` na mesma transação. Rodar de novo não acha nada e não duplica.
- **Quem chama:** `openPortfolioForServer` chama logo depois de `migrate`. A cópia antes também vale quando não há migração pendente mas existe um Resultado ativo sem `merged_at` (a pessoa voltou à imagem do M5 e retornou). Se a cópia ou a fusão falhar, o servidor sai sem mudar nada.
- **Lixeira:** o Resultado apagado continua na Lixeira até o prazo dele. Só ele aparece lá (`deleted_at` preenchido e `merged_at IS NULL`), e o purge de 30 dias não muda. Restaurar (tela ou IA) chama `mergeOutcomes` para aquele id na mesma transação: tira o `deleted_at`, marca `merged_at` e diz em português para qual Entrega foi.
- **Sem corte:**
  - Os limites novos são `result` 5000 e `result_metric` 200 letras visíveis.
  - O valor que veio da fusão pode passar disso.
  - Na edição, o limite é o maior entre o normal e o tamanho já gravado. Editar outro campo, ou encurtar, nunca corta nem recusa.
- **Saem:**
  - As rotas `/api/outcomes*`.
  - A contagem de Resultados no apagar da Entrega (`App.tsx`).
  - `OUTCOME_UI` do menu.
  - O tipo `outcome` e a contagem `outcomes` do Painel.
  - O endereço antigo de Resultados na tela leva às Entregas.
- **IA:**
  - `create_item` e `update_item` de delivery aceitam `result` e `metric`, e `list_items` devolve os dois.
  - Os kinds `outcome` de `list_items`, `create_item`, `update_item` e `delete_item` recebem a recusa: "Resultado agora faz parte da Entrega. Use kind delivery com result e metric." Nada é gravado.
  - `restore_item` com kind outcome continua funcionando (a Lixeira) e funde.
  - A cópia da IA continua antes de gravar (ADR 0010). O MCP não funde na partida.
- **Troca no sistema real (M5, banco 6, direto para o M7, num passo só):**
  - O servidor faz uma cópia (`schemaVersion: 6`), aplica 0007 a 0011, uma transação por arquivo, e depois funde.
  - Se falhar no meio, nada fica pela metade: a última versão inteira fica, e a próxima partida continua.
  - Voltar à imagem do M5 abre o banco 11. Lá os Resultados aparecem de novo, e a Entrega criada a partir de um Resultado sem Entrega aparece em dobro. Retornar ao M7 resolve, sem duplicar.
- **Restaurar cópia antiga** (banco 5 a 10): a restauração não migra. O servidor migra e funde ao abrir, com as mesmas regras.
- Dados de teste só em `.tmp/` ou em memória. O Docker só com nomes `m2-ensaio-7*`. Nunca Docker real, `portfolio-data`, `backups/` ou a porta 3210.

## Cuidados de tela
Os de docs/TEAM.md. Sem tela nova; seguir docs/design/SYSTEM.md.

## O que ler

- docs/specs/M7.md e este ticket
- docs/adr/0011-resultado-na-entrega.md, 0007-evolucao-do-banco.md (só "Decisão") e 0002-banco-sqlite-e-lixeira.md (só a Lixeira)
- src/core/migrations/0001-delivery.sql e 0005-outcome.sql
- src/core/index.ts (`openPortfolioForServer` e a Entrega), src/core/db.ts (`migrate`), src/core/outcome.ts, src/core/trash.ts, src/core/schemas.ts, src/core/panel.ts
- src/server/app.ts (as rotas de Resultados) e src/server/migration-0009.acceptance.test.ts (modelo)
- src/web/App.tsx, Deliveries.tsx, RecordDrawer.tsx, recordKinds.ts, outcomeUi.tsx, Panel.tsx, Trash.tsx
- src/mcp/writes.ts e src/mcp/server.ts
- docs/design/SYSTEM.md (só o formulário e o cartão)

## Onde testar

- **Migração e fusão (core, pasta em `.tmp/`):** `src/server/migration-0011.acceptance.test.ts`, a partir de um banco na **versão 6**, montado com as migrações 0001 a 0006. Os casos: Resultado ligado a 1 Entrega; 2 Resultados na mesma Entrega, em datas fora de ordem; 1 Resultado ligado a 2 Entregas; Resultado sem Entrega; Resultado ligado a uma Entrega que está na Lixeira; Resultado na Lixeira; e textos de 5000 letras com emoji e acento. Depois de abrir:
  - Os textos ficam iguais, letra por letra.
  - Nenhuma linha de `outcome` sumiu.
  - A cópia antes traz `schemaVersion: 6`.
  - Abrir de novo deixa o número de Entregas e os textos iguais.
- **Falha no meio:** `outcome-merge.acceptance.test.ts`. Com um erro injetado no 2º Resultado, o banco fica igual ao de antes (sem `merged_at` e sem Entrega nova). A próxima abertura completa.
- **Volta ao M5:** com o banco 11 e um Resultado novo sem `merged_at`, abrir faz cópia, funde 1 vez e não duplica.
- **Lixeira:** restaurar o Resultado funde na Entrega certa. Restaurar 2 vezes não duplica. Purgar depois de 30 dias apaga só ele.
- **Edição sem corte:** uma Entrega com `result` de 6000 letras aceita a edição do título e mantém as 6000.
- **Restaurar cópia antiga:** `restore` de uma cópia do banco 6, abrir pelo servidor e chegar ao mesmo resultado do 1º teste.
- **IA:** `src/mcp/ai-writes-m7.acceptance.test.ts`. Criar e editar Entrega com `result` e `metric`. Os 4 pedidos com kind outcome são recusados em português e nada muda. `restore_item` de outcome funde.
- **Tela:** `tests/e2e/702-*.spec.ts`. Os campos à vista no formulário, o cartão com resultado e número, sem "Resultados" no menu e no Painel, e o endereço antigo levando às Entregas.
- **Ensaio Docker** (no ticket de atualização do fim do marco, com nomes `m2-ensaio-7*`): imagem do M5 (7279345) com banco 6 cobrindo os casos acima, troca para o M7, volta ao M5 e retorno. Prova que o sistema real fica igual antes e depois.

## Fora de escopo
Busca, filtros, relatórios de resultados.
