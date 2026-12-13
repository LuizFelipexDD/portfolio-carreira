# 704 · Feedback: conversa e pessoa na mesma linha
Marco: 7 (ajuste) · Trilha: leve · Rótulo: AFK · Bloqueado por: nada

## Resultado para o usuário
Lê numa linha só com quem foi a conversa: "1:1 com Tschumi". Pedido do usuário em 2026-12-13.

## Critérios de aceite (Dado/Quando/Então)
1. Dado um Feedback com contexto "1:1" e pessoa "Tschumi", quando abro a lista, então vejo "1:1 com Tschumi" numa linha só, e não há mais a linha "de Tschumi".
2. A regra vale para qualquer contexto: "<contexto> com <pessoa>".
3. Só com contexto, mostra o contexto. Só com pessoa, mostra "de <pessoa>", como hoje. Sem os dois, não há linha.
4. A ordem fica: tipo; título; a linha da conversa; o que foi dito; Competências; data.
5. Os Feedbacks recentes do Painel seguem a mesma regra.

## Cuidados de tela
Os de docs/TEAM.md. A ordem de leitura é a do HTML.

## O que ler
- src/web/feedbackUi.tsx, src/web/Panel.tsx
- tests/e2e/ com 701 e 403 no nome (testes que conferem a ordem antiga)

## Onde testar
Tela: lista de Feedbacks e Painel.

## Fora de escopo
Formulário, dados guardados, IA.
