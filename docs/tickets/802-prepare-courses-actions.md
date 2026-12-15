# 802 · Preparar 1:1: Cursos concluídos e Ações feitas
Marco: 8 · Trilha: leve, se o sistema já guarda quando a Ação foi feita; completa, se for preciso guardar essa data (Arquiteto confirma) · Rótulo: AFK · Bloqueado por: 801

## Resultado para o usuário
Na tela "Preparar 1:1", no mesmo período, aparecem também os Cursos concluídos e as Ações do PDI feitas.

## Critérios de aceite (Dado/Quando/Então)
1. Cursos com situação "concluído" e data de conclusão dentro do período, com nome, plataforma e data. Curso concluído sem data de conclusão não entra, e a tela diz quantos ficaram de fora por isso.
2. Ações do PDI marcadas como feitas dentro do período, com a Ação, o Objetivo e o bloco (Curto, Médio ou Longo prazo).
3. Cada grupo mostra quantos itens tem; grupo vazio diz isso em uma frase.
4. Itens na Lixeira não aparecem. A tela não grava nada.

## Riscos e cuidados (só se a trilha for completa)
A preencher pelo Arquiteto.

## Cuidados de tela
Os de docs/TEAM.md e os do 801.

## O que ler
- docs/specs/M8.md, docs/design/M8.md, docs/tickets/801-prepare-screen-deliveries-feedbacks.md
- o código das telas Cursos e PDI

## Onde testar
Tela "Preparar 1:1": Curso concluído dentro e fora do período, sem data; Ação feita dentro e fora do período, Ação não feita.

## Fora de escopo
Copiar texto (803), Histórico de PDIs, Competências do período.
