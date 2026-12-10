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

Regras técnicas (Arquiteto; ADR 0007). **Só começa com 301 e 302 na main.** Sem mudança de código neste ticket.
1. **Ensaio**, rodado uma vez pelo Tester na pasta principal: `npm run rehearse:docker -- --from 83650a2 --to main`. `83650a2` é o código que o usuário roda hoje (fim do M2, banco na versão 5; ver `docs/ARCHITECTURE.md`, Ambiente do usuário). Se essa seção disser outra versão, use a de lá.
2. **O ensaio prova:** uma única cópia antes da migração, com `"schemaVersion": 5`; banco indo para a 6; o PDI antigo convertido como no 302, regra 11; Entregas, Feedbacks, Cursos, Resultados e Lixeira idênticos; criar Objetivo e Ação na versão nova; caminho de volta (a imagem do M2 abre o banco na 6 e lista as mesmas Entregas e Ações); foto de antes igual à de depois (`portfolio-carreira`, `portfolio-data`, imagem real com o mesmo ID e `backups/` iguais por hash). Uma cópia comum nova do container real, se ele religar sozinho, é observação e não falha.
3. **Falhou o ensaio:** nada vai para o usuário. O defeito volta ao 301 ou ao 302 e o ensaio roda de novo do zero.
4. **Roteiro `docs/roteiro-303.md`** (o PM escreve) copia o `roteiro-204.md` e muda só: o `manifest.json` esperado (`"schemaVersion": 5`, numa pasta com hora de depois do passo 2), as conferências (PDI com os Objetivos de antes e as mesmas Ações, botão novo, os 3 menus do M2) e as 3 perguntas. O único comando no sistema real continua `docker compose up -d --build`. Caminho de volta: não restaurar; mandar a saída ao PM.
5. **Ninguém do time** roda compose, para, reinicia ou grava no container, no volume ou em `backups/` reais; ler (`docker ps`, `docker logs`, `manifest.json`) é permitido.
6. Depois do "ok" e da confirmação do usuário, o Arquiteto atualiza "Ambiente do usuário" (banco na versão 6).

**Como o Tester prova:** relatório do script em `docs/specs/tests/303.md` com código 0, a cópia `schemaVersion: 5`, o PDI convertido e as fotos iguais. NÃO VERIFICADO até lá: a atualização real.

## O que ler
docs/TEAM.md, este ticket, docs/roteiro-204.md, docs/specs/tests/204.md, docs/ARCHITECTURE.md (Ambiente do usuário).

## Fora de escopo
Qualquer mudança de código.
