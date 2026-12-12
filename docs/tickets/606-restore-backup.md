# 606 · Restaurar uma cópia de segurança
Marco: 6 · Trilha: completa · Rótulo: AFK · Bloqueado por: nada · Risco: sim (dados reais e cópias)

## Resultado para o usuário
Se a IA (ou ele) estragar algo, existe um comando único para voltar o sistema a uma cópia de `backups/`. Hoje a cópia existe, mas o comando de restaurar ainda não (achado do Arquiteto no M6: o `restore.ts` do ADR 0003 nunca foi feito). Com a IA gravando, esse é o paraquedas.

## Critérios de aceite (Dado/Quando/Então)
1. Dado uma pasta de cópia válida, quando roda o comando de restaurar (fluxo do ADR 0003: parar, restaurar, subir), então banco e anexos ficam como na cópia.
2. Dado qualquer restauração, então antes de substituir o sistema faz uma cópia do estado atual (nada se perde).
3. Dado uma pasta que não é cópia (sem banco ou manifesto) ou com versão de banco mais nova que a do programa, então recusa com mensagem clara em português e não muda nada.
4. Dado a restauração terminada, então o programa abre normalmente (migrações aplicadas se a cópia for mais antiga) e os anexos abrem (depois do 603).
5. O guia de uso (README) e o roteiro do 605 explicam o comando em até 5 passos para o usuário.

## Riscos e cuidados
Regra do ADR 0003 ("Para restaurar") e do TEAM.md: a prova só roda em banco e pasta de cópias dentro de `.tmp/` e, no Docker, só em recursos `m2-ensaio-606*`. Nenhum agente roda o comando no volume `portfolio-data` nem em `backups/` reais. Cópia da partida e do estado atual feitas antes de substituir, sem DROP. Arquiteto confere o desenho; Reviewer e Tester provam.

## O que ler
docs/TEAM.md, este ticket, docs/adr/0003-dados-anexos-e-backup.md, docs/ARCHITECTURE.md ("Comandos"), `src/cli/backup.ts`, `src/core/backup.ts`.

## Onde testar (costuras)
Core/CLI com pasta temporária em `.tmp/`: cópia válida, cópia inválida, cópia mais nova, anexos.

## Fora de escopo
Botão de restaurar na tela; restaurar item por item.
