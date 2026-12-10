# 403 · Painel: resumo mês a mês e Feedbacks recentes
Marco: 4 · Rótulo: AFK · Bloqueado por: nada · Risco: não

## Resultado para o usuário
No Painel, abaixo dos 4 contadores, aparece "Seu ano, mês a mês": 12 blocos, um por mês do ano escolhido. Clicar num mês abre embaixo o que aconteceu nele. Na lateral, acima do checklist, aparecem os Feedbacks recentes.

Pedido do usuário (brief, 2026-12-09): "No meio da tela deve ter um resumo total de cada mes do ano, e na parte lateral feedbacks recentes e um checklist de tarefas que fazem parte do PDI."

## Critérios de aceite
1. Dado o Painel, então há o título "Seu ano, mês a mês", o seletor de ano (‹ ano ›, o mesmo que já muda o contador de Entregas) e 12 blocos de mês, de janeiro a dezembro.
2. Cada bloco mostra o mês, o total ("9 registros") e o detalhe "x entregas · x resultados / x feedbacks · x cursos". Conta pela data de cada registro; Curso conta pela data de conclusão (Curso "Em andamento" não entra). O mês atual traz "· mês atual".
3. Mês sem registro mostra "0 registros" com borda tracejada, como em `docs/design/SYSTEM.md` ("Bloco do mês").
4. Clicar num mês abre embaixo o detalhe: a lista do que aconteceu nele (tipo, título ou texto curto e dia), do mais recente ao mais antigo. Clicar de novo ou em outro mês troca/fecha. O bloco ativo tem `aria-pressed`.
5. Os totais e a lista do mês vêm do core (uma conta só, sem repetir na tela) e ignoram o que está na Lixeira.
6. Ao criar, editar ou apagar um registro, os blocos se atualizam sozinhos, sem recarregar a página (como já acontece com os contadores).
7. Lateral: "Feedbacks recentes" mostra os 5 mais recentes (sem filtro de ano), cada um com etiqueta Elogio ou Ponto de melhoria, de quem, trecho curto do que foi dito e data. Abaixo, o link "Ver todos os Feedbacks →". Sem Feedback: "Nenhum Feedback ainda." Fica acima do checklist "O que fazer".
8. Se a API falhar ao recarregar, os blocos e a lista continuam na tela, com aviso em português.
9. Em 390 px: meses em 3 colunas (ou 2), sem rolagem lateral, alvos com 44 px; lateral desce para baixo dos meses.

## Riscos e cuidados
Só leitura de dados que já existem. Não grava, não muda banco, Docker, cópias nem IA.
Toca em ticket aberto ao mesmo tempo? O 404 mexe só em `src/mcp`; este ticket mexe no Painel e na conta do Painel. Sem arquivo em comum.
Cuidados de tela (fixo): foco volta ao botão de origem ao fechar janela; Tab preso dentro da janela aberta; foco e lista mantidos quando a API falha; seletores de teste com `exact`; texto de erro em português, como em `docs/design/SYSTEM.md`.
Os contadores e o checklist do Painel não podem mudar de comportamento (testes `103-*`, `301-*` seguem passando sem afrouxar).

## Decisões já tomadas (PM)
- Sem Designer: o visual está em `docs/design/prototypes/C` (blocos do mês, "Feedbacks recentes") e em `docs/design/SYSTEM.md`. Onde faltar detalhe, siga o protótipo C e registre o que decidiu em SYSTEM.md.
- Detalhe do mês: só leitura, sem botões de editar. Ver tudo continua nas telas de cada tipo.
- Ano padrão = ano atual (como o contador de Entregas).

## O que ler
docs/TEAM.md, este ticket, docs/design/SYSTEM.md (seções do Painel, "Bloco do mês", contador), `docs/design/prototypes/C/index.html`. Técnicos: `src/web/Panel.tsx`, `src/web/App.tsx`, `src/web/styles.css`, `src/core` (conta do Painel) e `src/server/app.ts` (rota do Painel), testes `103-*`.

## Onde testar (costuras)
Core (Vitest): totais por mês e o que a Lixeira esconde. Tela (E2E_PORT da delegação): 12 blocos, mês vazio, clique, troca de ano, atualização sozinha, falha da API, 390 px.

## Fora de escopo
Editar ou apagar pelo detalhe do mês; filtro por tipo; gráfico; mudar contadores ou checklist.
