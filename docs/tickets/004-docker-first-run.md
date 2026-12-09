# 004 · Primeira vez no Docker, com o usuário
Marco: 0 · Rótulo: HITL · Bloqueado por: 001, 002, 003 e Docker instalado pelo usuário

## Resultado para o usuário
O usuário sobe o sistema com 1 comando, registra uma Entrega, desliga e liga de novo e ela continua lá; conecta o Claude Code e pergunta "quais são minhas entregas?".

## Critérios de aceite (Dado/Quando/Então)
1. Dado o Docker instalado, quando rodo `docker compose up -d --build`, então abro o endereço do README e vejo o Painel.
2. Quando registro, rodo `docker compose down` e `up -d` de novo, então a Entrega continua lá.
3. Quando conecto o Claude Code com o comando do README e pergunto "quais são minhas entregas?", então ele responde com a Entrega registrada.

## Decisões já tomadas
Spec M0, histórias 4 e 5 (parte HITL); ADRs 0001, 0004.

## Onde testar
Roteiro manual com o usuário.

## Fora de escopo
Claude Desktop (205).
