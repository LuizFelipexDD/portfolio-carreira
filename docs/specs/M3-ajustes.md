# Ajustes do Marco 3 · PDI mais limpo (401, 402)

## Problema
Com vários Objetivos, a tela PDI ficou cheia: cada Ação mostra tudo o tempo todo, há botões "Editar" e "Apagar" em toda parte e a etiqueta "Objetivo: nome" repete o que o cartão já diz.

## Histórias
1. Como usuário, vejo as Ações só pelo título e abro a que quero.
2. Como usuário, edito ou excluo um Objetivo ou uma Ação pelo menu de 3 pontinhos.

## Tickets
| Ticket | O que o usuário vê | Risco | Bloqueado por |
|---|---|---|---|
| 401 | Ação recolhível, menu de 3 pontinhos, sem etiqueta repetida no PDI | não | nada |

No fechamento: ensaio no Docker com nomes temporários e o comando para o usuário atualizar.

## Decisões
Ver `docs/tickets/401-pdi-cleaner-cards.md` ("Decisões já tomadas").

## Fora de escopo
Dados, API, Painel e as outras telas.
