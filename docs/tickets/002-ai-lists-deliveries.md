# 002 · A IA lista as Entregas
Marco: 0 · Rótulo: AFK · Bloqueado por: 001

## Resultado para o usuário
Perguntando ao Claude Code "quais são minhas entregas?", ele responde com as Entregas registradas. O README explica o comando de conexão.

## Critérios de aceite (Dado/Quando/Então)
1. Dado 2 Entregas salvas, quando a IA pede a lista de ferramentas, então vê `list_items`.
2. Quando a IA chama `list_items` com tipo Entrega, então recebe as 2, com título e data, em ordem da mais recente.

## Decisões já tomadas
Spec M0, decisões 7 e 10; ADR 0004.

## Onde testar (costuras)
MCP (Vitest + InMemoryTransport). Conexão real fica no 004.

## Fora de escopo
Criar, editar, apagar pela IA (M2); outros tipos.
