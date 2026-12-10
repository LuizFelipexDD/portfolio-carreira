# 303 · Atualizar o sistema no computador do usuário (Marco 3)
Marco: 3 · Rótulo: HITL · Bloqueado por: 301, 302 · Risco: sim

## Resultado para o usuário
O sistema real roda a versão nova (Painel automático, botão novo, "Situação" sem marrom, PDI com vários Objetivos) com todos os dados de antes.

## Critérios de aceite
1. Dado o roteiro `docs/roteiro-303.md` (modelo: `docs/roteiro-204.md`), quando o usuário roda o único comando no sistema real e confere os passos, então existe uma cópia em `backups/` com a versão do banco anterior, o PDI antigo aparece com Objetivos e Ações iguais e os 3 menus do M2 seguem intactos.
2. O usuário responde 3 perguntas de sim ou não e o PM só fecha o marco depois.

## Riscos e cuidados
Porta sem volta: só o usuário mexe no Docker real, depois do "ok" explícito dele. Ninguém do time roda compose, para, reinicia ou grava no container, no volume ou em `backups/` reais. Regras técnicas do Arquiteto (como no 204): ensaio final no Docker com nomes temporários (`npm run rehearse:docker`), caminho de volta, foto antes e depois. O Tester roda o ensaio e escreve `docs/specs/tests/303.md`. O Arquiteto confere o roteiro e atualiza "Ambiente do usuário" só depois da confirmação do usuário.
Atenção: reabrir o Docker Desktop religa o container antigo e gera uma cópia comum extra (já aconteceu no M2).

## O que ler
docs/TEAM.md, este ticket, docs/roteiro-204.md, docs/specs/tests/204.md, docs/ARCHITECTURE.md (Ambiente do usuário).

## Fora de escopo
Qualquer mudança de código.
