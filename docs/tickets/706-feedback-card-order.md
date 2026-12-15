# 706 · Feedback: nova ordem do card na lista
Marco: 7 (ajuste) · Trilha: leve · Rótulo: AFK · Bloqueado por: nada

## Resultado para o usuário
O card de Feedback mostra, nesta ordem exata: Ponto de melhoria ou Elogio; Título; a conversa ("1:1 com Tschumi" ou "Informal com Bruno"); a data. Pedido do usuário em 2026-12-14: "Deve ser exibido nesta ordem exata 'Ponto de melhoria ou elogio, Titulo, 1:1 ou informal e a data'".

## Critérios de aceite (Dado/Quando/Então)
1. Dado um Feedback com tipo, título, conversa, pessoa e data, quando abro a lista de Feedbacks, então leio de cima para baixo: tipo; título; linha da conversa (regra do 704); data.
2. O que foi dito e as Competências vêm depois da data, nessa ordem (decisão do PM).
3. Sem título ou sem linha da conversa, a linha que falta some e a ordem das outras se mantém.
4. Os Feedbacks recentes do Painel seguem a mesma ordem (decisão do PM, para as duas telas ficarem iguais).
5. A ordem de leitura do leitor de tela é a do HTML (sem reordenar por CSS).

## Cuidados de tela
Os de docs/TEAM.md. A ordem de leitura é a do HTML.

## O que ler
- src/web/feedbackUi.tsx, src/web/Panel.tsx, src/web/format.ts
- tests/e2e/ com 701, 704 e 403 no nome (testes que conferem a ordem atual)

## Onde testar
Tela: lista de Feedbacks e Painel (Feedbacks recentes).

## Fora de escopo
Formulário (705), dados guardados, IA, o texto da linha da conversa (704).
