# 705 · Feedback: nova ordem dos campos no formulário
Marco: 7 (ajuste) · Trilha: leve · Rótulo: AFK · Bloqueado por: 704 (mesma tela)

## Resultado para o usuário
Ao anotar um Feedback, preenche primeiro o que importa. Pedido do usuário em 2026-12-13.

## Critérios de aceite (Dado/Quando/Então)
1. Dado o formulário de Feedback (novo e editar), então os primeiros campos são, nesta ordem: Título; o que disseram; Elogio ou Ponto de melhoria; data.
2. Os demais campos (conversa, de quem, Competências e outros) vêm depois da data, na ordem de hoje.
3. Ao abrir o formulário, o foco vai para o Título. O Tab segue a ordem da tela.
4. Quais campos são obrigatórios, avisos de erro, salvar, editar e cancelar continuam iguais. Com erro, o foco vai ao primeiro campo com erro na nova ordem.

## Cuidados de tela
Os de docs/TEAM.md. A ordem de leitura é a do HTML, sem reordenar por CSS.

## O que ler
- src/web/feedbackUi.tsx, src/web/RecordDrawer.tsx
- tests/e2e/ com 701 no nome (conferem "Título logo depois do tipo", que muda)

## Onde testar
Tela: formulário de Feedback, novo e editar.

## Fora de escopo
Ordem das informações na lista e no Painel; dados guardados; IA; outros formulários.
