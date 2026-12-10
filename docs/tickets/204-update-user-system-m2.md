# 204 · Atualizar o sistema no computador do usuário
Marco: 2 · Rótulo: HITL · Bloqueado por: 201, 202, 203 · Risco: sim

## Resultado para o usuário
O usuário segue um roteiro curto, atualiza o Portfólio de Carreira no Docker dele sem perder nada e confere os 3 tipos novos e os 2 contadores.

## Critérios de aceite (Dado/Quando/Então)
1. Dado o sistema real com os dados atuais, quando o usuário segue o roteiro, então os dados de antes continuam (Entregas, PDI, Lixeira).
2. Então Feedbacks, Cursos e Resultados aparecem no menu, e os contadores "Feedbacks" e "Cursos concluídos" mostram números.
3. Então existe uma cópia de segurança feita antes da atualização.
4. Antes disso, o time rodou o script de ensaio (nomes `m2-ensaio*`) com banco de teste vindo da versão do M1, sem defeito.

## Riscos e cuidados
Toca em dados reais do usuário? **Sim**. Cópias de segurança? **Sim**. Docker do usuário? **Sim**: container `portfolio-carreira`, volume `portfolio-data` e `backups/`. A IA grava algo? Não. Migração? Sim.
**Porta sem volta:** só o usuário mexe no Docker real, seguindo o roteiro, depois do "ok" dele. O time faz o ensaio completo antes, só com nomes temporários. Regras técnicas abaixo (Arquiteto).

Regras técnicas (Arquiteto; ADR 0007). **Só começa com 201, 202 e 203 na main.** Sem mudança de código neste ticket.
1. **Ensaio com o script do 201**, rodado pelo Tester na pasta principal: `npm run rehearse:docker -- --from 951be29 --to main`. `951be29` é a versão que o usuário roda hoje (fim do M1, banco na versão 2); se o `STATUS.md` disser outra, use a de lá. Os passos do script (nomes `m2-ensaio*`, foto antes e depois, limpeza num `finally`) estão no ticket 201, regra 7.
2. **O ensaio tem que provar a subida do usuário de uma vez, de 2 para 5:** uma única cópia antes da migração, com `"schemaVersion": 2`; os 3 tipos novos respondem e aceitam 1 item; Entregas, PDI e Lixeira idênticos; caminho de volta ok (a imagem antiga abre o banco migrado).
3. **Falhou o ensaio:** nada vai para o usuário. O defeito volta ao ticket de origem (201, 202 ou 203) e o ensaio roda de novo do zero.
4. **Roteiro `docs/roteiro-204.md`** copia o `roteiro-104.md` e muda só: o `manifest.json` esperado (`"schemaVersion": 2`), a conferência dos menus Feedbacks, Cursos e Resultados e dos 2 contadores, e as 3 perguntas finais. O único comando no sistema real continua `docker compose up -d --build`. Caminho de volta: não restaurar; mandar a saída ao PM (a imagem anterior abre o banco novo).
5. **Ninguém do time** roda compose, para, reinicia ou grava no container `portfolio-carreira`, no volume `portfolio-data` ou em `backups/`. Ler (`docker ps`, `docker logs`) é permitido.
6. Depois do "ok" e da confirmação do usuário, o Arquiteto atualiza "Ambiente do usuário" em `docs/ARCHITECTURE.md` (banco na versão 5).

**Como o Tester prova:** relatório do script em `docs/specs/tests/204.md` com código 0, a cópia com `schemaVersion: 2`, os 3 tipos novos e a foto de antes igual à de depois (`portfolio-carreira`, `portfolio-data` e a imagem real com o mesmo ID; `backups/` sem mudança). Depois, as respostas do usuário ao roteiro. NÃO VERIFICADO até lá: a atualização real.

## Decisões já tomadas
`docs/specs/M2.md` (Decisões); `docs/PROJECT.md`; `docs/design/SYSTEM.md`.

## O que ler
docs/TEAM.md, este ticket, docs/specs/M2.md, docs/design/SYSTEM.md e o protótipo do Designer do M2 (quando existir). Técnicos: `docs/roteiro-104.md` (modelo), `docs/ARCHITECTURE.md` (Ambiente do usuário), o script de ensaio do 201.

## Onde testar (costuras)
Ensaio com o script do 201 (feito pelo time) e roteiro manual do usuário.

## Fora de escopo
Qualquer mudança de funcionalidade; apagar dados; mexer em `backups/`.
