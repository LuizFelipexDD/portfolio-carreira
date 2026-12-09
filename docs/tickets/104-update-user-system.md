# 104 · Atualizar o sistema no computador do usuário
Marco: 1 · Rótulo: HITL · Bloqueado por: 101, 102, 103 · Risco: sim

## Resultado para o usuário
Um roteiro curto, `docs/roteiro-104.md`, leva o sistema do usuário para a versão nova sem perder as Entregas que ele já tem. Antes, o time ensaia tudo num container de nome temporário.

## Critérios de aceite (Dado/Quando/Então)
1. Dado um banco com Entregas na versão do Marco 0, quando o sistema novo liga, então as Entregas continuam iguais e uma cópia de antes da atualização fica em `backups`.
2. O ensaio do time roda só em container e volume de nome temporário, com o build sem cache, e é apagado ao terminar.
3. O roteiro tem no máximo 5 passos, a tabela de erros prováveis e 3 perguntas de sim ou não.
4. O usuário roda o roteiro e responde as 3 perguntas.

## Riscos e cuidados
Mexe no Docker e nos dados reais do usuário (porta sem volta: o PM pede o "ok" antes). Regras técnicas (Arquiteto, ADR 0007):
1. **Até o usuário rodar o roteiro, ninguém do time toca no sistema real:**
   - nem no container `portfolio-carreira`, no volume `portfolio-data` ou em `backups/`;
   - nem no `docker compose` do projeto: o `compose.yaml` tem esses nomes fixos e subiria por cima do sistema real;
   - nada de `docker exec`, `docker stop` ou `docker volume rm` nesses nomes.
2. **O ensaio usa só `docker build` e `docker run`**, com nomes que começam por `m1-ensaio` (imagem, container e volume) e uma porta diferente da 3210 (ex.: 3399). Em vez de montar uma pasta do Windows em `/backups`, o ensaio usa `-e BACKUP_DIR=/data/backups`, dentro do volume de ensaio. Assim a janela Filesharing não abre na tela do usuário.
3. **O ensaio prova a migração com dados da versão anterior:**
   - imagem `m1-ensaio-m0`, montada de uma worktree em `.tmp/wt/m0` no commit `e103bdf`;
   - grava 2 Entregas pela API;
   - para, e liga a imagem nova (`--no-cache`) sobre o mesmo volume.
4. **Evidência do ensaio** (no `docs/specs/tests/104.md`):
   - as 2 Entregas iguais antes e depois;
   - `/data/backups` com uma cópia de `schemaVersion: 1` feita antes da migração;
   - o log da partida mostrando a cópia antes da migração.
5. **Limpeza:** apagar container, volume, imagens `m1-ensaio*` e `.tmp/wt/m0`, e mostrar `docker ps -a`, `docker volume ls` e `docker images` sem eles.
6. **Roteiro do usuário:**
   - `docker compose up -d --build` no commit novo;
   - conferir que `backups\` tem uma cópia nova, feita antes da atualização (o manifest diz versão 1);
   - conferir que as Entregas antigas aparecem.
   - O caminho de volta, se a versão nova não ligar: os dados continuam no volume (a migração só acrescenta) e a cópia está em `backups\`. O usuário manda a tela para o PM, e ninguém improvisa restauração.

## Decisões já tomadas
`docs/specs/M1.md`; `docs/roteiro-004.md` (modelo); `docs/TEAM.md` (Docker).

## O que ler
docs/TEAM.md, este ticket, docs/roteiro-004.md e docs/ARCHITECTURE.md (Ambiente do usuário). Técnicos: ADR 0007, `compose.yaml` e `Dockerfile`.

## Onde testar (costuras)
Container temporário; depois o uso real pelo usuário.

## Fora de escopo
Restaurar uma cópia antiga; backup a cada 24 h.
