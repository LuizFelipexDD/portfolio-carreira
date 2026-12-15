# 801 · Preparar 1:1: período, Entregas e Feedbacks
Marco: 8 · Trilha: leve (só leitura) · Rótulo: AFK · Bloqueado por: spec de tela do Designer (`docs/design/M8.md`)

## Resultado para o usuário
Uma tela nova, "Preparar 1:1", no menu. Ela abre já com o período desde a última Avaliação até hoje e mostra, desse período, as Entregas com Resultado e os Feedbacks separados em Elogios e Pontos de melhoria.

## Critérios de aceite (Dado/Quando/Então)
1. Dado que existe ao menos uma Avaliação, quando abro "Preparar 1:1", então o período vem preenchido do dia seguinte ao "Até" da Avaliação mais recente até hoje, e a tela diz em palavras qual é o período.
2. Dado que não existe Avaliação (ou nenhuma tem "Até"), quando abro a tela, então o período são os últimos 3 meses até hoje.
3. Posso trocar o período por: "Desde a última Avaliação", "Últimos 3 meses", "Período de uma Avaliação" (escolho a Avaliação e vale o "De" e o "Até" dela) e datas que eu escolho. A lista muda na hora.
4. Entregas do período (pela data da Entrega), da mais recente para a mais antiga, com título, data, Resultado e números. Entrega sem Resultado também aparece.
5. Feedbacks do período, em dois grupos, Elogios e Pontos de melhoria, cada um com título, a linha da conversa e o que foi dito.
6. Cada grupo mostra quantos itens tem. Grupo vazio diz isso em uma frase, sem sumir.
7. Itens na Lixeira não aparecem.
8. A tela não grava nada.

## Cuidados de tela
Os de docs/TEAM.md, mais: as datas "De" e "Até" aceitam teclado; a troca de período avisa o leitor de tela que a lista mudou; a conta do período padrão vem do core, sem repetir na tela.

## O que ler
- docs/specs/M8.md, docs/design/M8.md, docs/GLOSSARY.md
- o código das telas Entregas, Feedbacks e Avaliações e do Painel

## Onde testar
Tela "Preparar 1:1", com e sem Avaliação, período padrão, troca de período, itens na Lixeira, 360 px.

## Fora de escopo
Cursos e Ações (802), copiar texto (803), IA, exportar PDF.
