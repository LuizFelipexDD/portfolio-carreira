# 707 · Feedback: a linha da conversa fica abaixo do título
Marco: 7 (ajuste) · Trilha: leve · Rótulo: AFK · Bloqueado por: nada

## Resultado para o usuário
No card de Feedback, o subtítulo (a linha da conversa, ex.: "1:1 com Tschumi") fica numa linha própria, logo abaixo do título, e não ao lado dele. Pedido do usuário em 2026-12-14: "no ultimo ajuste o subtitulo deve ficar abaixo do titulo".

## Critérios de aceite (Dado/Quando/Então)
1. Dado um Feedback com título e conversa, quando abro a lista de Feedbacks, então o título ocupa uma linha e "1:1 com Tschumi" aparece na linha de baixo, alinhado à esquerda com o título.
2. Nada mais aparece na mesma linha do título ou do subtítulo (a data fica na linha seguinte, como no 706).
3. A ordem continua a do 706: tipo; título; subtítulo; data; o que foi dito; Competências.
4. Vale também para os Feedbacks recentes do Painel.
5. Em tela larga e no celular (360 px), o subtítulo fica abaixo do título.
6. Se hoje o subtítulo já estiver abaixo do título em alguma das telas, mande captura e diga o que aparece ao lado do título.

## Cuidados de tela
Os de docs/TEAM.md. A ordem de leitura é a do HTML.

## O que ler
- docs/tickets/706-feedback-card-order.md
- src/web/feedbackUi.tsx, src/web/Panel.tsx, src/web/RecordList.tsx, src/web/records.ts
- tests/e2e/ com 706 e 701 no nome

## Onde testar
Tela: lista de Feedbacks e Painel, em tela larga e a 360 px.

## Fora de escopo
Formulário, texto da linha da conversa, dados guardados, IA.
