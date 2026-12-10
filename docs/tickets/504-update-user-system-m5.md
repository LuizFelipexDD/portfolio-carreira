# 504 · Atualizar o sistema no computador do usuário (Marcos 4 e 5)
Marco: 5 · Rótulo: HITL · Bloqueado por: 501, 502, 503 (integrados) · Risco: sim
Substitui o 405: o usuário ainda não atualizou, então uma só atualização leva tudo (401 a 404 e 501 a 503).

## Resultado para o usuário
O sistema do computador dele roda a versão nova: PDI mais limpo (401, 402), Painel mês a mês e Feedbacks recentes (403), IA lendo tudo (404), menu de 3 pontinhos nas listas (502), seta fixa e animação fluida (501) e tema claro/escuro (503). Dados e cópias de antes continuam lá.

## Critérios de aceite
1. Roteiro `docs/roteiro-504.md` (parta de `docs/roteiro-405.md`, que fica marcado como substituído), em português simples, com o que ver em cada passo, incluindo o botão de tema e o menu de 3 pontinhos nas listas. Sem migração de banco; a cópia de segurança do início continua sendo conferida.
2. Antes do "ok" do usuário, o Tester prova num container, volume e imagem de nome temporário (`m2-ensaio*`) que a main monta e liga, que o arquivo do tema (`/theme.js`) é entregue, que o Painel, o PDI e as listas novas aparecem, que a escolha de tema se mantém ao recarregar e que a IA (servidor MCP) lista os 5 tipos. Sistema real igual antes e depois.
3. Só depois do "ok" do usuário ele roda o `docker compose up -d --build`; ele é quem roda.

## Riscos e cuidados
Toca no Docker do usuário e nas cópias. Nenhum agente mexe no container `portfolio-carreira`, no volume `portfolio-data` nem em `backups/`. Regra técnica do ensaio e do roteiro: igual à do ticket 405 (nunca `docker compose` no ensaio; só `docker build`/`docker run` com nomes temporários; partida em `06c8351` e troca para a main no mesmo volume); acrescente o que o 503 mudou (o build agora copia a pasta pública com o script de tema). Arquiteto.

## O que ler
docs/TEAM.md, `docs/tickets/405-update-user-system-m4.md`, `docs/roteiro-405.md`, `docs/ARCHITECTURE.md` ("Ambiente do usuário"), `docs/design/M5-theme.md`.

## Fora de escopo
Novas funções; IA gravar.
